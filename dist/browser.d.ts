import { Browser, BrowserContext, Page } from "playwright";
export interface BrowserSession {
    browser: Browser;
    context: BrowserContext;
    page: Page;
}
export interface WingstopLocation {
    id: string;
    name: string;
    address: string;
    city: string;
    state: string;
    zip: string;
    phone: string;
    hours: string;
    distance?: string;
    supportsDelivery: boolean;
    coordinates?: {
        lat: number;
        lng: number;
    };
}
export interface WingstopFlavor {
    id: string;
    name: string;
    heatLevel: "mild" | "medium" | "hot" | "extra-hot" | "none";
    description: string;
}
export interface WingstopMenuItem {
    id: string;
    name: string;
    description: string;
    price: number;
    calories?: number;
    category: string;
    availableFlavors?: WingstopFlavor[];
    availableSizes?: string[];
    imageUrl?: string;
}
export interface OrderItem {
    id: string;
    menuItemId: string;
    name: string;
    quantity: number;
    price: number;
    flavor?: string;
    size?: string;
    customizations: Record<string, string>;
}
export interface Order {
    items: OrderItem[];
    subtotal: number;
    tax: number;
    total: number;
    couponCode?: string;
    couponDiscount: number;
    locationId?: string;
    orderType?: "pickup" | "delivery";
}
export interface RewardsInfo {
    points: number;
    tier: string;
    availableOffers: Array<{
        id: string;
        title: string;
        description: string;
        pointsCost?: number;
    }>;
    nextReward?: string;
    pointsToNextReward?: number;
}
export declare function getBrowserSession(headless?: boolean): Promise<BrowserSession>;
export declare function saveCookies(context: BrowserContext): Promise<void>;
export declare function closeBrowserSession(): Promise<void>;
export declare function navigateTo(page: Page, url: string): Promise<void>;
export declare function findLocations(page: Page, location: string): Promise<WingstopLocation[]>;
export declare function getMenu(page: Page, category?: string): Promise<WingstopMenuItem[]>;
export declare function createOrder(locationId: string, orderType: "pickup" | "delivery"): Order;
export declare function addItem(item: Omit<OrderItem, "id">): Order;
export declare function removeItem(itemId: string): Order;
export declare function applyCoupon(code: string): {
    order: Order;
    message: string;
};
export declare function getOrder(): Order;
export declare function getRewards(page: Page): Promise<RewardsInfo>;
//# sourceMappingURL=browser.d.ts.map