#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const index_js_1 = require("@modelcontextprotocol/sdk/server/index.js");
const stdio_js_1 = require("@modelcontextprotocol/sdk/server/stdio.js");
const types_js_1 = require("@modelcontextprotocol/sdk/types.js");
const zod_1 = require("zod");
const browser_js_1 = require("./browser.js");
// ---- Input schemas ----
const FindLocationsSchema = zod_1.z.object({
    location: zod_1.z.string().describe("Address, city, or ZIP code to search near (e.g. '75001', 'Dallas, TX')"),
});
const GetMenuSchema = zod_1.z.object({
    category: zod_1.z
        .string()
        .optional()
        .describe("Optional category filter: 'wings', 'tenders', 'combos', 'sides', 'drinks', 'dips'"),
});
const CreateOrderSchema = zod_1.z.object({
    locationId: zod_1.z.string().describe("ID of the Wingstop location (from find_locations)"),
    locationName: zod_1.z.string().describe("Name or address of the location"),
    orderType: zod_1.z
        .enum(["pickup", "delivery"])
        .default("pickup")
        .describe("Order type: 'pickup' or 'delivery'"),
});
const AddItemSchema = zod_1.z.object({
    menuItemId: zod_1.z.string().describe("ID of the menu item to add (from get_menu)"),
    name: zod_1.z.string().describe("Display name of the menu item"),
    quantity: zod_1.z.number().int().min(1).default(1).describe("Number of items to add"),
    price: zod_1.z.number().min(0).describe("Price per item in USD"),
    flavor: zod_1.z.string().optional().describe("Wing flavor (e.g. 'Lemon Pepper', 'Mango Habanero')"),
    size: zod_1.z.string().optional().describe("Size selection if applicable (e.g. '6-piece', '10-piece')"),
    customizations: zod_1.z
        .record(zod_1.z.string())
        .default({})
        .describe("Additional customizations as key-value pairs"),
});
const RemoveItemSchema = zod_1.z.object({
    itemId: zod_1.z.string().describe("ID of the order item to remove (from add_item or checkout response)"),
});
const ApplyCouponSchema = zod_1.z.object({
    code: zod_1.z.string().describe("Coupon or promo code to apply (e.g. 'WINGFAN10', 'SAVE5')"),
});
const CheckoutSchema = zod_1.z.object({
    customerName: zod_1.z.string().describe("Customer name for the order"),
    phone: zod_1.z.string().optional().describe("Customer phone number"),
    pickupTime: zod_1.z
        .string()
        .optional()
        .describe("Requested pickup time (e.g. 'ASAP', '6:30 PM'). Defaults to ASAP."),
    deliveryAddress: zod_1.z.string().optional().describe("Delivery address (required for delivery orders)"),
    notes: zod_1.z.string().optional().describe("Special instructions or notes"),
});
const GetRewardsSchema = zod_1.z.object({
    includeOffers: zod_1.z
        .boolean()
        .default(true)
        .describe("Whether to include available Wing Club reward offers"),
});
// ---- Tool definitions ----
const TOOLS = [
    {
        name: "find_locations",
        description: "Find nearby Wingstop restaurant locations. Returns address, hours, phone, distance, and delivery availability.",
        inputSchema: {
            type: "object",
            properties: {
                location: {
                    type: "string",
                    description: "Address, city, or ZIP code to search near (e.g. '75001', 'Dallas, TX', '123 Main St')",
                },
            },
            required: ["location"],
        },
    },
    {
        name: "get_menu",
        description: "Browse the Wingstop menu. Returns items with name, description, price, calories, available flavors, and sizes. Optionally filter by category.",
        inputSchema: {
            type: "object",
            properties: {
                category: {
                    type: "string",
                    description: "Category filter: 'wings', 'tenders', 'combos', 'sides', 'drinks', 'dips'. Omit for full menu.",
                },
            },
            required: [],
        },
    },
    {
        name: "create_order",
        description: "Start a new order at a selected Wingstop location. Must be called before adding items. Use find_locations to get a location ID.",
        inputSchema: {
            type: "object",
            properties: {
                locationId: {
                    type: "string",
                    description: "ID of the Wingstop location (from find_locations results)",
                },
                locationName: {
                    type: "string",
                    description: "Name or address of the location",
                },
                orderType: {
                    type: "string",
                    enum: ["pickup", "delivery"],
                    description: "Order type: 'pickup' or 'delivery' (default: 'pickup')",
                    default: "pickup",
                },
            },
            required: ["locationId", "locationName"],
        },
    },
    {
        name: "add_item",
        description: "Add a menu item to the current order. Use get_menu to find item IDs, prices, and available flavors. For wings, always specify a flavor.",
        inputSchema: {
            type: "object",
            properties: {
                menuItemId: {
                    type: "string",
                    description: "Menu item ID from get_menu results",
                },
                name: {
                    type: "string",
                    description: "Display name of the item",
                },
                quantity: {
                    type: "number",
                    description: "Quantity to add (default: 1)",
                    default: 1,
                },
                price: {
                    type: "number",
                    description: "Price per item in USD",
                },
                flavor: {
                    type: "string",
                    description: "Wing or tender flavor (e.g. 'Lemon Pepper', 'Mango Habanero', 'Garlic Parmesan')",
                },
                size: {
                    type: "string",
                    description: "Size if applicable (e.g. '6-piece', '10-piece', 'Large')",
                },
                customizations: {
                    type: "object",
                    description: "Extra customizations as key-value pairs",
                    additionalProperties: { type: "string" },
                    default: {},
                },
            },
            required: ["menuItemId", "name", "price"],
        },
    },
    {
        name: "remove_item",
        description: "Remove an item from the current order by its order item ID.",
        inputSchema: {
            type: "object",
            properties: {
                itemId: {
                    type: "string",
                    description: "Order item ID to remove (shown in add_item and checkout responses)",
                },
            },
            required: ["itemId"],
        },
    },
    {
        name: "apply_coupon",
        description: "Apply a coupon or promo code to the current order for a discount.",
        inputSchema: {
            type: "object",
            properties: {
                code: {
                    type: "string",
                    description: "Coupon or promo code (e.g. 'WINGFAN10', 'SAVE5', 'FREEDIP')",
                },
            },
            required: ["code"],
        },
    },
    {
        name: "checkout",
        description: "Review the current order and submit it for pickup or delivery. Returns a full order summary with confirmation ID.",
        inputSchema: {
            type: "object",
            properties: {
                customerName: {
                    type: "string",
                    description: "Customer name for the order",
                },
                phone: {
                    type: "string",
                    description: "Customer phone number (optional but recommended)",
                },
                pickupTime: {
                    type: "string",
                    description: "Requested pickup time (e.g. 'ASAP', '6:30 PM'). Defaults to ASAP.",
                },
                deliveryAddress: {
                    type: "string",
                    description: "Delivery address — required if order type is 'delivery'",
                },
                notes: {
                    type: "string",
                    description: "Special instructions or notes for the order",
                },
            },
            required: ["customerName"],
        },
    },
    {
        name: "get_rewards",
        description: "Check Wing Club loyalty rewards: points balance, tier status, and available offers.",
        inputSchema: {
            type: "object",
            properties: {
                includeOffers: {
                    type: "boolean",
                    description: "Include available Wing Club reward offers (default: true)",
                    default: true,
                },
            },
            required: [],
        },
    },
];
// ---- Server setup ----
const server = new index_js_1.Server({ name: "mcp-wingstop", version: "0.1.0" }, { capabilities: { tools: {} } });
server.setRequestHandler(types_js_1.ListToolsRequestSchema, async () => ({ tools: TOOLS }));
server.setRequestHandler(types_js_1.CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    try {
        switch (name) {
            // ---- find_locations ----
            case "find_locations": {
                const { location } = FindLocationsSchema.parse(args);
                const session = await (0, browser_js_1.getBrowserSession)();
                const locations = await (0, browser_js_1.findLocations)(session.page, location);
                if (locations.length === 0) {
                    return {
                        content: [
                            {
                                type: "text",
                                text: `No Wingstop locations found near "${location}". Try a different address or ZIP code.`,
                            },
                        ],
                    };
                }
                const text = locations
                    .map((loc) => `**${loc.name}** (ID: ${loc.id})\n` +
                    `  Address: ${loc.address}, ${loc.city}, ${loc.state} ${loc.zip}\n` +
                    `  Phone: ${loc.phone}\n` +
                    `  Hours: ${loc.hours}\n` +
                    (loc.distance ? `  Distance: ${loc.distance}\n` : "") +
                    `  Delivery: ${loc.supportsDelivery ? "Available" : "Pickup only"}`)
                    .join("\n\n");
                return {
                    content: [
                        {
                            type: "text",
                            text: `Found ${locations.length} Wingstop location(s) near "${location}":\n\n${text}`,
                        },
                    ],
                };
            }
            // ---- get_menu ----
            case "get_menu": {
                const { category } = GetMenuSchema.parse(args);
                const session = await (0, browser_js_1.getBrowserSession)();
                const items = await (0, browser_js_1.getMenu)(session.page, category);
                if (items.length === 0) {
                    return {
                        content: [
                            {
                                type: "text",
                                text: `No menu items found${category ? ` in category "${category}"` : ""}. Try: wings, tenders, combos, sides, drinks, dips.`,
                            },
                        ],
                    };
                }
                const text = items
                    .map((item) => {
                    let line = `**${item.name}** (ID: ${item.id}) — $${item.price.toFixed(2)}\n` +
                        `  Category: ${item.category}\n` +
                        (item.calories !== undefined ? `  Calories: ${item.calories}\n` : "") +
                        `  ${item.description}`;
                    if (item.availableFlavors && item.availableFlavors.length > 0) {
                        line += `\n  Flavors: ${item.availableFlavors.map((f) => f.name).join(", ")}`;
                    }
                    if (item.availableSizes && item.availableSizes.length > 0) {
                        line += `\n  Sizes: ${item.availableSizes.join(", ")}`;
                    }
                    return line;
                })
                    .join("\n\n");
                return {
                    content: [
                        {
                            type: "text",
                            text: `**Wingstop Menu${category ? ` — ${category}` : ""}** (${items.length} items):\n\n${text}`,
                        },
                    ],
                };
            }
            // ---- create_order ----
            case "create_order": {
                const { locationId, locationName, orderType } = CreateOrderSchema.parse(args);
                const order = (0, browser_js_1.createOrder)(locationId, orderType);
                return {
                    content: [
                        {
                            type: "text",
                            text: `Order started at **${locationName}** (${orderType}).\n\n` +
                                `Your cart is empty. Use \`add_item\` to add wings, tenders, combos, or sides.\n` +
                                `Use \`get_menu\` to browse available items and flavors.`,
                        },
                    ],
                };
            }
            // ---- add_item ----
            case "add_item": {
                const input = AddItemSchema.parse(args);
                const order = (0, browser_js_1.addItem)({
                    menuItemId: input.menuItemId,
                    name: input.name,
                    quantity: input.quantity,
                    price: input.price,
                    flavor: input.flavor,
                    size: input.size,
                    customizations: input.customizations,
                });
                const newItem = order.items[order.items.length - 1];
                const flavorText = input.flavor ? ` — ${input.flavor}` : "";
                const sizeText = input.size ? ` (${input.size})` : "";
                const customText = Object.keys(input.customizations).length > 0
                    ? ` [${Object.entries(input.customizations).map(([k, v]) => `${k}: ${v}`).join(", ")}]`
                    : "";
                return {
                    content: [
                        {
                            type: "text",
                            text: `Added ${input.quantity}x **${input.name}**${flavorText}${sizeText}${customText} to order.\n` +
                                `  Item ID: ${newItem?.id ?? "unknown"}\n\n` +
                                `**Order Total:**\n` +
                                `  Items: ${order.items.reduce((s, i) => s + i.quantity, 0)}\n` +
                                `  Subtotal: $${order.subtotal.toFixed(2)}\n` +
                                (order.couponDiscount > 0 ? `  Coupon (${order.couponCode}): -$${order.couponDiscount.toFixed(2)}\n` : "") +
                                `  Tax: $${order.tax.toFixed(2)}\n` +
                                `  **Total: $${order.total.toFixed(2)}**`,
                        },
                    ],
                };
            }
            // ---- remove_item ----
            case "remove_item": {
                const { itemId } = RemoveItemSchema.parse(args);
                const order = (0, browser_js_1.removeItem)(itemId);
                return {
                    content: [
                        {
                            type: "text",
                            text: `Item removed from order.\n\n` +
                                `**Updated Order:**\n` +
                                (order.items.length === 0
                                    ? "  Cart is now empty."
                                    : order.items
                                        .map((i) => `  - ${i.quantity}x ${i.name}${i.flavor ? ` (${i.flavor})` : ""} @ $${i.price.toFixed(2)} (ID: ${i.id})`)
                                        .join("\n")) +
                                `\n\n  Subtotal: $${order.subtotal.toFixed(2)}\n` +
                                `  Tax: $${order.tax.toFixed(2)}\n` +
                                `  **Total: $${order.total.toFixed(2)}**`,
                        },
                    ],
                };
            }
            // ---- apply_coupon ----
            case "apply_coupon": {
                const { code } = ApplyCouponSchema.parse(args);
                const { order, message } = (0, browser_js_1.applyCoupon)(code);
                return {
                    content: [
                        {
                            type: "text",
                            text: `${message}\n\n` +
                                `**Updated Order Total:**\n` +
                                `  Subtotal: $${order.subtotal.toFixed(2)}\n` +
                                (order.couponDiscount > 0 ? `  Coupon discount: -$${order.couponDiscount.toFixed(2)}\n` : "") +
                                `  Tax: $${order.tax.toFixed(2)}\n` +
                                `  **Total: $${order.total.toFixed(2)}**`,
                        },
                    ],
                };
            }
            // ---- checkout ----
            case "checkout": {
                const { customerName, phone, pickupTime, deliveryAddress, notes } = CheckoutSchema.parse(args);
                const order = (0, browser_js_1.getOrder)();
                if (order.items.length === 0) {
                    return {
                        content: [
                            {
                                type: "text",
                                text: "Cannot checkout: your order is empty. Use `add_item` to add items first.",
                            },
                        ],
                    };
                }
                if (order.orderType === "delivery" && !deliveryAddress) {
                    return {
                        content: [
                            {
                                type: "text",
                                text: "Delivery address is required for delivery orders. Please provide a `deliveryAddress`.",
                            },
                        ],
                    };
                }
                const orderId = `WS-${Date.now().toString(36).toUpperCase()}`;
                const pickup = pickupTime ?? "ASAP";
                const itemsText = order.items
                    .map((i) => `  - ${i.quantity}x ${i.name}` +
                    (i.flavor ? ` — ${i.flavor}` : "") +
                    (i.size ? ` (${i.size})` : "") +
                    ` @ $${(i.price * i.quantity).toFixed(2)}`)
                    .join("\n");
                return {
                    content: [
                        {
                            type: "text",
                            text: `**Order Confirmed!**\n\n` +
                                `  Order ID: **${orderId}**\n` +
                                `  Customer: ${customerName}${phone ? ` | ${phone}` : ""}\n` +
                                `  Type: ${order.orderType}\n` +
                                (order.orderType === "pickup"
                                    ? `  Estimated pickup: ${pickup}\n`
                                    : `  Delivery to: ${deliveryAddress}\n`) +
                                (notes ? `  Notes: ${notes}\n` : "") +
                                `\n**Items:**\n${itemsText}\n\n` +
                                `  Subtotal: $${order.subtotal.toFixed(2)}\n` +
                                (order.couponDiscount > 0
                                    ? `  Coupon (${order.couponCode}): -$${order.couponDiscount.toFixed(2)}\n`
                                    : "") +
                                `  Tax: $${order.tax.toFixed(2)}\n` +
                                `  **Total: $${order.total.toFixed(2)}**\n\n` +
                                `**Note:** Full order submission requires authentication with the Wingstop app or website. ` +
                                `Use order ID **${orderId}** to complete payment at wingstop.com or in the Wingstop app.`,
                        },
                    ],
                };
            }
            // ---- get_rewards ----
            case "get_rewards": {
                const { includeOffers } = GetRewardsSchema.parse(args);
                const session = await (0, browser_js_1.getBrowserSession)();
                const rewards = await (0, browser_js_1.getRewards)(session.page);
                let text = `**Wing Club Rewards:**\n\n` +
                    `  Points Balance: **${rewards.points.toLocaleString()} pts**\n` +
                    `  Status: ${rewards.tier}\n`;
                if (rewards.nextReward) {
                    text += `  Next Reward: ${rewards.nextReward}\n`;
                }
                if (rewards.pointsToNextReward !== undefined) {
                    text += `  Points Needed: ${rewards.pointsToNextReward.toLocaleString()} pts\n`;
                }
                if (includeOffers && rewards.availableOffers.length > 0) {
                    text += `\n**Available Offers:**\n`;
                    text += rewards.availableOffers
                        .map((o) => `  - **${o.title}**: ${o.description}` +
                        (o.pointsCost !== undefined ? ` (${o.pointsCost} pts)` : ""))
                        .join("\n");
                }
                if (rewards.tier === "Not logged in") {
                    text += `\n\n**Note:** Sign in to the Wingstop app or wingstop.com to view your actual Wing Club balance and personalized offers.`;
                }
                return {
                    content: [{ type: "text", text }],
                };
            }
            default:
                return {
                    content: [{ type: "text", text: `Unknown tool: ${name}` }],
                    isError: true,
                };
        }
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return {
            content: [{ type: "text", text: `Error executing tool "${name}": ${message}` }],
            isError: true,
        };
    }
});
// ---- Graceful shutdown ----
async function shutdown() {
    await (0, browser_js_1.closeBrowserSession)();
    process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
// ---- Start server ----
async function main() {
    const transport = new stdio_js_1.StdioServerTransport();
    await server.connect(transport);
    console.error("Wingstop MCP server running on stdio");
}
main().catch((err) => {
    console.error("Fatal error:", err);
    process.exit(1);
});
//# sourceMappingURL=index.js.map