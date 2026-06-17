#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const index_js_1 = require("@modelcontextprotocol/sdk/server/index.js");
const stdio_js_1 = require("@modelcontextprotocol/sdk/server/stdio.js");
const types_js_1 = require("@modelcontextprotocol/sdk/types.js");
// ─────────────────────────────────────────────────────────────────────────────
// HONEST STUB.
//
// This connector previously FABRICATED success responses (fake order /
// reservation / booking / confirmation ids) for actions that never actually
// happened — there is no real network or browser automation behind the action
// tools. Rather than mislead callers, every tool now returns an explicit,
// honest "not implemented" refusal. Tool discovery (names + schemas) is left
// unchanged so existing clients keep working; only the behavior is honest.
// ─────────────────────────────────────────────────────────────────────────────
const server = new index_js_1.Server({ name: "mcp-wingstop", version: "0.1.0" }, { capabilities: { tools: {} } });
const TOOLS = [
    {
        name: "find_locations",
        description: "[NOT IMPLEMENTED] Find nearby Wingstop restaurant locations. Returns address, hours, phone, distance, and delivery availability.",
        inputSchema: {
            type: "object",
            properties: {
                location: {
                    type: "string",
                    description: "[NOT IMPLEMENTED] Address, city, or ZIP code to search near (e.g. '75001', 'Dallas, TX', '123 Main St')",
                },
            },
            required: ["location"],
        },
    },
    {
        name: "get_menu",
        description: "[NOT IMPLEMENTED] Browse the Wingstop menu. Returns items with name, description, price, calories, available flavors, and sizes. Optionally filter by category.",
        inputSchema: {
            type: "object",
            properties: {
                category: {
                    type: "string",
                    description: "[NOT IMPLEMENTED] Category filter: 'wings', 'tenders', 'combos', 'sides', 'drinks', 'dips'. Omit for full menu.",
                },
            },
            required: [],
        },
    },
    {
        name: "create_order",
        description: "[NOT IMPLEMENTED] Start a new order at a selected Wingstop location. Must be called before adding items. Use find_locations to get a location ID.",
        inputSchema: {
            type: "object",
            properties: {
                locationId: {
                    type: "string",
                    description: "[NOT IMPLEMENTED] ID of the Wingstop location (from find_locations results)",
                },
                locationName: {
                    type: "string",
                    description: "[NOT IMPLEMENTED] Name or address of the location",
                },
                orderType: {
                    type: "string",
                    enum: ["pickup", "delivery"],
                    description: "[NOT IMPLEMENTED] Order type: 'pickup' or 'delivery' (default: 'pickup')",
                    default: "pickup",
                },
            },
            required: ["locationId", "locationName"],
        },
    },
    {
        name: "add_item",
        description: "[NOT IMPLEMENTED] Add a menu item to the current order. Use get_menu to find item IDs, prices, and available flavors. For wings, always specify a flavor.",
        inputSchema: {
            type: "object",
            properties: {
                menuItemId: {
                    type: "string",
                    description: "[NOT IMPLEMENTED] Menu item ID from get_menu results",
                },
                name: {
                    type: "string",
                    description: "[NOT IMPLEMENTED] Display name of the item",
                },
                quantity: {
                    type: "number",
                    description: "[NOT IMPLEMENTED] Quantity to add (default: 1)",
                    default: 1,
                },
                price: {
                    type: "number",
                    description: "[NOT IMPLEMENTED] Price per item in USD",
                },
                flavor: {
                    type: "string",
                    description: "[NOT IMPLEMENTED] Wing or tender flavor (e.g. 'Lemon Pepper', 'Mango Habanero', 'Garlic Parmesan')",
                },
                size: {
                    type: "string",
                    description: "[NOT IMPLEMENTED] Size if applicable (e.g. '6-piece', '10-piece', 'Large')",
                },
                customizations: {
                    type: "object",
                    description: "[NOT IMPLEMENTED] Extra customizations as key-value pairs",
                    additionalProperties: { type: "string" },
                    default: {},
                },
            },
            required: ["menuItemId", "name", "price"],
        },
    },
    {
        name: "remove_item",
        description: "[NOT IMPLEMENTED] Remove an item from the current order by its order item ID.",
        inputSchema: {
            type: "object",
            properties: {
                itemId: {
                    type: "string",
                    description: "[NOT IMPLEMENTED] Order item ID to remove (shown in add_item and checkout responses)",
                },
            },
            required: ["itemId"],
        },
    },
    {
        name: "apply_coupon",
        description: "[NOT IMPLEMENTED] Apply a coupon or promo code to the current order for a discount.",
        inputSchema: {
            type: "object",
            properties: {
                code: {
                    type: "string",
                    description: "[NOT IMPLEMENTED] Coupon or promo code (e.g. 'WINGFAN10', 'SAVE5', 'FREEDIP')",
                },
            },
            required: ["code"],
        },
    },
    {
        name: "checkout",
        description: "[NOT IMPLEMENTED] Review the current order and submit it for pickup or delivery. Returns a full order summary with confirmation ID.",
        inputSchema: {
            type: "object",
            properties: {
                customerName: {
                    type: "string",
                    description: "[NOT IMPLEMENTED] Customer name for the order",
                },
                phone: {
                    type: "string",
                    description: "[NOT IMPLEMENTED] Customer phone number (optional but recommended)",
                },
                pickupTime: {
                    type: "string",
                    description: "[NOT IMPLEMENTED] Requested pickup time (e.g. 'ASAP', '6:30 PM'). Defaults to ASAP.",
                },
                deliveryAddress: {
                    type: "string",
                    description: "[NOT IMPLEMENTED] Delivery address — required if order type is 'delivery'",
                },
                notes: {
                    type: "string",
                    description: "[NOT IMPLEMENTED] Special instructions or notes for the order",
                },
            },
            required: ["customerName"],
        },
    },
    {
        name: "get_rewards",
        description: "[NOT IMPLEMENTED] Check Wing Club loyalty rewards: points balance, tier status, and available offers.",
        inputSchema: {
            type: "object",
            properties: {
                includeOffers: {
                    type: "boolean",
                    description: "[NOT IMPLEMENTED] Include available Wing Club reward offers (default: true)",
                    default: true,
                },
            },
            required: [],
        },
    },
];
server.setRequestHandler(types_js_1.ListToolsRequestSchema, async () => ({
    tools: TOOLS,
}));
server.setRequestHandler(types_js_1.CallToolRequestSchema, async (request) => {
    const { name } = request.params;
    return {
        content: [
            {
                type: "text",
                text: JSON.stringify({
                    success: false,
                    implemented: false,
                    tool: name,
                    error: "This Wingstop connector is not implemented. No real order was placed or modified. Use https://www.wingstop.com.",
                }),
            },
        ],
        isError: true,
    };
});
async function main() {
    const transport = new stdio_js_1.StdioServerTransport();
    await server.connect(transport);
    process.stderr.write("mcp-wingstop MCP server (honest stub) running on stdio\n");
}
main().catch((err) => {
    process.stderr.write(`Fatal error: ${err}\n`);
    process.exit(1);
});
//# sourceMappingURL=index.js.map