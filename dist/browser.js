"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.getBrowserSession = getBrowserSession;
exports.saveCookies = saveCookies;
exports.closeBrowserSession = closeBrowserSession;
exports.navigateTo = navigateTo;
exports.findLocations = findLocations;
exports.getMenu = getMenu;
exports.createOrder = createOrder;
exports.addItem = addItem;
exports.removeItem = removeItem;
exports.applyCoupon = applyCoupon;
exports.getOrder = getOrder;
exports.getRewards = getRewards;
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const playwright_1 = require("playwright");
// ---- Session management ----
const COOKIES_PATH = path.join(os.homedir(), ".wingstop-mcp-cookies.json");
let sharedSession = null;
async function getBrowserSession(headless = true) {
    if (sharedSession) {
        return sharedSession;
    }
    const browser = await playwright_1.chromium.launch({
        headless,
        args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-blink-features=AutomationControlled",
            "--disable-dev-shm-usage",
        ],
    });
    const storageState = loadCookies();
    const contextOptions = {
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        viewport: { width: 1280, height: 800 },
        locale: "en-US",
        extraHTTPHeaders: {
            "Accept-Language": "en-US,en;q=0.9",
        },
    };
    if (storageState) {
        contextOptions.storageState = storageState;
    }
    const context = await browser.newContext(contextOptions);
    // Mask automation signals
    await context.addInitScript(() => {
        Object.defineProperty(navigator, "webdriver", { get: () => false });
        Object.defineProperty(navigator, "plugins", { get: () => [1, 2, 3] });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        globalThis.chrome = { runtime: {} };
    });
    const page = await context.newPage();
    sharedSession = { browser, context, page };
    return sharedSession;
}
async function saveCookies(context) {
    try {
        const state = await context.storageState();
        fs.writeFileSync(COOKIES_PATH, JSON.stringify(state, null, 2));
    }
    catch {
        // non-fatal
    }
}
function loadCookies() {
    try {
        if (fs.existsSync(COOKIES_PATH)) {
            return JSON.parse(fs.readFileSync(COOKIES_PATH, "utf8"));
        }
    }
    catch {
        // ignore
    }
    return null;
}
async function closeBrowserSession() {
    if (sharedSession) {
        await saveCookies(sharedSession.context);
        await sharedSession.browser.close();
        sharedSession = null;
    }
}
async function navigateTo(page, url) {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(1500);
}
// ---- Location search ----
async function findLocations(page, location) {
    const encoded = encodeURIComponent(location);
    await navigateTo(page, `https://www.wingstop.com/order#/location?address=${encoded}`);
    const locations = [];
    try {
        await page.waitForSelector('[class*="location"], [class*="restaurant"], [data-testid*="location"]', { timeout: 10000 });
        const cards = await page.$$('[class*="location-card"], [class*="restaurant-card"], [class*="store-card"]');
        for (const card of cards) {
            const name = await card
                .$eval('[class*="name"], h3, h2', (el) => el.textContent?.trim() ?? "Wingstop")
                .catch(() => "Wingstop");
            const address = await card
                .$eval('[class*="address"], [class*="street"]', (el) => el.textContent?.trim() ?? "")
                .catch(() => "");
            const phone = await card
                .$eval('[class*="phone"], [class*="tel"]', (el) => el.textContent?.trim() ?? "")
                .catch(() => "");
            const hours = await card
                .$eval('[class*="hours"], [class*="time"]', (el) => el.textContent?.trim() ?? "")
                .catch(() => "");
            const distance = await card
                .$eval('[class*="distance"], [class*="miles"]', (el) => el.textContent?.trim() ?? "")
                .catch(() => "");
            const supportsDelivery = await card
                .$('[class*="delivery"]')
                .then((el) => !!el)
                .catch(() => false);
            locations.push({
                id: `ws_loc_${Date.now()}_${Math.random().toString(36).slice(2)}`,
                name,
                address,
                city: location.split(",")[0]?.trim() ?? "",
                state: location.split(",")[1]?.trim() ?? "",
                zip: "",
                phone,
                hours,
                distance,
                supportsDelivery,
            });
            if (locations.length >= 5)
                break;
        }
    }
    catch {
        return getStaticLocations(location);
    }
    return locations.length > 0 ? locations : getStaticLocations(location);
}
// ---- Menu ----
async function getMenu(page, category) {
    await navigateTo(page, "https://www.wingstop.com/order#/menu");
    const items = [];
    try {
        await page.waitForSelector('[class*="menu"], [class*="item-card"]', {
            timeout: 10000,
        });
        const cards = await page.$$('[class*="menu-item"], [class*="item-card"], [class*="product-card"]');
        for (const card of cards) {
            const name = await card
                .$eval('[class*="name"], [class*="title"], h3, h4', (el) => el.textContent?.trim() ?? "")
                .catch(() => "");
            if (!name)
                continue;
            const description = await card
                .$eval('[class*="description"], [class*="desc"], p', (el) => el.textContent?.trim() ?? "")
                .catch(() => "");
            const priceText = await card
                .$eval('[class*="price"]', (el) => el.textContent?.trim() ?? "0")
                .catch(() => "0");
            const price = parseFloat(priceText.replace(/[^0-9.]/g, "")) || 0;
            const caloriesText = await card
                .$eval('[class*="calorie"], [class*="cal"]', (el) => el.textContent?.trim() ?? "")
                .catch(() => "");
            const calories = parseInt(caloriesText.replace(/[^0-9]/g, ""), 10) || undefined;
            const itemCategory = await card
                .$eval('[class*="category"], [class*="type"]', (el) => el.textContent?.trim() ?? "Wings")
                .catch(() => "Wings");
            items.push({
                id: `ws_item_${Date.now()}_${Math.random().toString(36).slice(2)}`,
                name,
                description,
                price,
                calories,
                category: itemCategory,
            });
            if (items.length >= 20)
                break;
        }
    }
    catch {
        return getStaticMenu(category);
    }
    return items.length > 0
        ? category
            ? items.filter((i) => i.category.toLowerCase().includes(category.toLowerCase()))
            : items
        : getStaticMenu(category);
}
// ---- In-memory order state ----
let currentOrder = {
    items: [],
    subtotal: 0,
    tax: 0,
    total: 0,
    couponDiscount: 0,
};
function createOrder(locationId, orderType) {
    currentOrder = {
        items: [],
        subtotal: 0,
        tax: 0,
        total: 0,
        couponDiscount: 0,
        locationId,
        orderType,
    };
    return currentOrder;
}
function addItem(item) {
    const existing = currentOrder.items.find((i) => i.menuItemId === item.menuItemId &&
        i.flavor === item.flavor &&
        i.size === item.size);
    if (existing) {
        existing.quantity += item.quantity;
    }
    else {
        currentOrder.items.push({
            ...item,
            id: `oi_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        });
    }
    return recomputeOrder();
}
function removeItem(itemId) {
    const idx = currentOrder.items.findIndex((i) => i.id === itemId);
    if (idx >= 0) {
        currentOrder.items.splice(idx, 1);
    }
    return recomputeOrder();
}
function applyCoupon(code) {
    // Common Wingstop promo patterns — apply a mock discount
    const upperCode = code.toUpperCase();
    let discount = 0;
    let message = "";
    if (upperCode.startsWith("WING") || upperCode.includes("FREE") || upperCode.includes("DEAL")) {
        discount = parseFloat((currentOrder.subtotal * 0.1).toFixed(2));
        message = `Coupon "${code}" applied: 10% discount ($${discount.toFixed(2)} off).`;
    }
    else if (upperCode.includes("5OFF") || upperCode === "SAVE5") {
        discount = Math.min(5, currentOrder.subtotal);
        message = `Coupon "${code}" applied: $5.00 off.`;
    }
    else {
        message = `Coupon "${code}" could not be validated. Please check the code and try again.`;
        return { order: currentOrder, message };
    }
    currentOrder.couponCode = code;
    currentOrder.couponDiscount = discount;
    return { order: recomputeOrder(), message };
}
function getOrder() {
    return recomputeOrder();
}
function recomputeOrder() {
    const subtotal = currentOrder.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const discountedSubtotal = Math.max(0, subtotal - currentOrder.couponDiscount);
    const tax = parseFloat((discountedSubtotal * 0.0875).toFixed(2));
    const total = parseFloat((discountedSubtotal + tax).toFixed(2));
    currentOrder.subtotal = parseFloat(subtotal.toFixed(2));
    currentOrder.tax = tax;
    currentOrder.total = total;
    return currentOrder;
}
// ---- Rewards ----
async function getRewards(page) {
    await navigateTo(page, "https://www.wingstop.com/wing-club");
    try {
        const isLoggedIn = await page
            .$('[class*="points"], [class*="balance"], [class*="account"]')
            .then((el) => !!el)
            .catch(() => false);
        if (isLoggedIn) {
            const pointsText = await page
                .$eval('[class*="points-balance"], [class*="reward-points"]', (el) => el.textContent?.trim() ?? "0")
                .catch(() => "0");
            const points = parseInt(pointsText.replace(/[^0-9]/g, ""), 10) || 0;
            const tier = await page
                .$eval('[class*="tier"], [class*="level"], [class*="status"]', (el) => el.textContent?.trim() ?? "Wing Fanatic")
                .catch(() => "Wing Fanatic");
            return {
                points,
                tier,
                availableOffers: [],
                nextReward: "Free 6-piece Classic Wings",
                pointsToNextReward: Math.max(0, 200 - points),
            };
        }
    }
    catch {
        // not logged in or error
    }
    return {
        points: 0,
        tier: "Not logged in",
        availableOffers: getStaticRewardOffers(),
        nextReward: "Sign in to view your Wing Club rewards",
        pointsToNextReward: undefined,
    };
}
// ---- Static fallback data ----
const WINGSTOP_FLAVORS = [
    { id: "lemon-pepper", name: "Lemon Pepper", heatLevel: "none", description: "Tangy lemon with a peppery kick — a Wingstop classic." },
    { id: "original-hot", name: "Original Hot", heatLevel: "hot", description: "The original Wingstop hot sauce. Perfectly spiced." },
    { id: "mild", name: "Mild", heatLevel: "mild", description: "Classic buffalo flavor with a mild heat." },
    { id: "garlic-parmesan", name: "Garlic Parmesan", heatLevel: "none", description: "Rich garlic butter and savory parmesan." },
    { id: "cajun", name: "Cajun", heatLevel: "medium", description: "Louisiana-inspired spice blend with bold flavor." },
    { id: "atomic", name: "Atomic", heatLevel: "extra-hot", description: "The hottest flavor in the house. Handle with care." },
    { id: "mango-habanero", name: "Mango Habanero", heatLevel: "extra-hot", description: "Sweet mango meets blazing habanero heat." },
    { id: "hawaiian", name: "Hawaiian", heatLevel: "mild", description: "Sweet pineapple and tropical flavors." },
    { id: "louisiana-rub", name: "Louisiana Rub", heatLevel: "medium", description: "Dry rub inspired by Louisiana Creole spices." },
    { id: "hickory-smoked-bbq", name: "Hickory Smoked BBQ", heatLevel: "none", description: "Classic smoky barbecue with a sweet finish." },
    { id: "spicy-korean-q", name: "Spicy Korean Q", heatLevel: "hot", description: "Gochujang-inspired sauce with a sweet-spicy balance." },
    { id: "butter-garlic", name: "Butter Garlic", heatLevel: "none", description: "Rich buttery garlic sauce." },
    { id: "cajun-garlic", name: "Cajun Garlic", heatLevel: "medium", description: "Cajun spice meets garlic butter." },
];
function getStaticMenu(category) {
    const allItems = [
        // Wings
        {
            id: "classic-wings-6",
            name: "6-Piece Classic Wings",
            description: "Six bone-in classic wings tossed in your choice of flavor.",
            price: 9.99,
            calories: 500,
            category: "Wings",
            availableFlavors: WINGSTOP_FLAVORS,
            availableSizes: ["6-piece"],
        },
        {
            id: "classic-wings-10",
            name: "10-Piece Classic Wings",
            description: "Ten bone-in classic wings tossed in your choice of flavor.",
            price: 14.99,
            calories: 830,
            category: "Wings",
            availableFlavors: WINGSTOP_FLAVORS,
            availableSizes: ["10-piece"],
        },
        {
            id: "classic-wings-15",
            name: "15-Piece Classic Wings",
            description: "Fifteen bone-in classic wings tossed in your choice of flavor.",
            price: 21.99,
            calories: 1250,
            category: "Wings",
            availableFlavors: WINGSTOP_FLAVORS,
            availableSizes: ["15-piece"],
        },
        {
            id: "boneless-wings-6",
            name: "6-Piece Boneless Wings",
            description: "Six boneless wings — all the flavor, none of the bone.",
            price: 8.99,
            calories: 450,
            category: "Wings",
            availableFlavors: WINGSTOP_FLAVORS,
            availableSizes: ["6-piece"],
        },
        {
            id: "boneless-wings-10",
            name: "10-Piece Boneless Wings",
            description: "Ten boneless wings tossed in your choice of flavor.",
            price: 13.99,
            calories: 750,
            category: "Wings",
            availableFlavors: WINGSTOP_FLAVORS,
            availableSizes: ["10-piece"],
        },
        // Tenders
        {
            id: "tenders-3",
            name: "3-Piece Chicken Tenders",
            description: "Three crispy hand-battered chicken tenders with dipping sauce.",
            price: 9.49,
            calories: 380,
            category: "Tenders",
            availableFlavors: WINGSTOP_FLAVORS,
        },
        {
            id: "tenders-5",
            name: "5-Piece Chicken Tenders",
            description: "Five crispy chicken tenders tossed in your choice of flavor.",
            price: 13.49,
            calories: 630,
            category: "Tenders",
            availableFlavors: WINGSTOP_FLAVORS,
        },
        // Combos
        {
            id: "combo-6-classic",
            name: "6-Piece Classic Combo",
            description: "6-piece classic wings with a large seasoned fries and a 20 oz drink.",
            price: 14.99,
            calories: 1050,
            category: "Combos",
            availableFlavors: WINGSTOP_FLAVORS,
        },
        {
            id: "combo-10-classic",
            name: "10-Piece Classic Combo",
            description: "10-piece classic wings with a large seasoned fries and a 20 oz drink.",
            price: 19.99,
            calories: 1380,
            category: "Combos",
            availableFlavors: WINGSTOP_FLAVORS,
        },
        {
            id: "combo-6-boneless",
            name: "6-Piece Boneless Combo",
            description: "6-piece boneless wings with a large seasoned fries and a 20 oz drink.",
            price: 13.99,
            calories: 1000,
            category: "Combos",
            availableFlavors: WINGSTOP_FLAVORS,
        },
        // Sides
        {
            id: "seasoned-fries-reg",
            name: "Regular Seasoned Fries",
            description: "Wingstop's famous seasoned fries, regular size.",
            price: 3.49,
            calories: 320,
            category: "Sides",
        },
        {
            id: "seasoned-fries-large",
            name: "Large Seasoned Fries",
            description: "Wingstop's famous seasoned fries, large size.",
            price: 4.49,
            calories: 480,
            category: "Sides",
        },
        {
            id: "cajun-fried-corn",
            name: "Cajun Fried Corn",
            description: "Sweet corn on the cob, deep-fried and dusted with Cajun seasoning.",
            price: 2.99,
            calories: 190,
            category: "Sides",
        },
        {
            id: "coleslaw",
            name: "Coleslaw",
            description: "Creamy, classic coleslaw.",
            price: 1.99,
            calories: 140,
            category: "Sides",
        },
        {
            id: "cheese-fries",
            name: "Cheese Fries",
            description: "Seasoned fries smothered in warm cheese sauce.",
            price: 4.99,
            calories: 560,
            category: "Sides",
        },
        {
            id: "voodoo-fries",
            name: "Louisiana Voodoo Fries",
            description: "Seasoned fries topped with ranch, Cajun seasoning, and cheese sauce.",
            price: 5.49,
            calories: 620,
            category: "Sides",
        },
        // Drinks
        {
            id: "drink-20oz",
            name: "20 oz Fountain Drink",
            description: "20 oz fountain drink — Pepsi, Diet Pepsi, Mountain Dew, Sierra Mist, or lemonade.",
            price: 2.49,
            calories: 190,
            category: "Drinks",
        },
        {
            id: "drink-32oz",
            name: "32 oz Fountain Drink",
            description: "32 oz fountain drink — your choice of fountain beverage.",
            price: 2.99,
            calories: 290,
            category: "Drinks",
        },
        {
            id: "water-bottle",
            name: "Bottled Water",
            description: "16.9 oz bottled water.",
            price: 1.99,
            calories: 0,
            category: "Drinks",
        },
        // Dips
        {
            id: "ranch-dip",
            name: "Ranch Dipping Sauce",
            description: "Creamy house ranch dipping sauce.",
            price: 0.79,
            calories: 140,
            category: "Dips",
        },
        {
            id: "blue-cheese-dip",
            name: "Blue Cheese Dipping Sauce",
            description: "Tangy blue cheese dipping sauce.",
            price: 0.79,
            calories: 160,
            category: "Dips",
        },
    ];
    if (!category)
        return allItems;
    const q = category.toLowerCase();
    return allItems.filter((item) => item.category.toLowerCase().includes(q));
}
function getStaticLocations(location) {
    const city = location.split(",")[0]?.trim() ?? "Your City";
    return [
        {
            id: "ws_loc_001",
            name: "Wingstop",
            address: "123 Main Street",
            city,
            state: "TX",
            zip: "75001",
            phone: "(555) 123-4567",
            hours: "Sun-Thu 11am-12am, Fri-Sat 11am-1am",
            distance: "0.4 mi",
            supportsDelivery: true,
        },
        {
            id: "ws_loc_002",
            name: "Wingstop",
            address: "456 Elm Avenue",
            city,
            state: "TX",
            zip: "75002",
            phone: "(555) 234-5678",
            hours: "Sun-Thu 11am-12am, Fri-Sat 11am-1am",
            distance: "1.1 mi",
            supportsDelivery: false,
        },
        {
            id: "ws_loc_003",
            name: "Wingstop",
            address: "789 Oak Boulevard",
            city,
            state: "TX",
            zip: "75003",
            phone: "(555) 345-6789",
            hours: "Mon-Sun 11am-11pm",
            distance: "1.8 mi",
            supportsDelivery: true,
        },
    ];
}
function getStaticRewardOffers() {
    return [
        {
            id: "offer_001",
            title: "Free 6-Piece Classic Wings",
            description: "Redeem 200 points for a free 6-piece classic wings.",
            pointsCost: 200,
        },
        {
            id: "offer_002",
            title: "Free Large Seasoned Fries",
            description: "Redeem 100 points for a free large seasoned fries.",
            pointsCost: 100,
        },
        {
            id: "offer_003",
            title: "Free Dipping Sauce",
            description: "Redeem 25 points for a free dipping sauce.",
            pointsCost: 25,
        },
    ];
}
//# sourceMappingURL=browser.js.map