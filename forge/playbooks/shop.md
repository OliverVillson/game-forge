# Playbook: shop and service sim

Running a small shop, stall, cafe or workshop: buy stock or ingredients, set
prices or craft items, serve customers with preferences, and upgrade.

## Typical core loop
restock/prepare -> open -> customers arrive with wants -> serve/craft/price -> earn -> upgrade shop or recipes -> attract better customers

## Systems that fit
- **Customers**: arrival rate by hour, patience, budget, favourite items; regulars with friendship.
- **Inventory/crafting**: ingredients -> recipes -> products; spoilage optional.
- **Pricing/demand**: price vs willingness to pay; reputation raises demand.
- **Upgrades**: more counter slots, faster crafting, decor that raises reputation.
- **Day cycle**: open hours, end-of-day ledger.

## Pacing
First upgrade within 2-3 in-game days. Customer patience 20-60 game minutes.
Ingredient cost 30-50% of sale price. Reputation should grow slowly and visibly.

## Layout
Side or three-quarter view of the shop counter; queue of customers with
thought bubbles showing wants; HUD with money, time, reputation; build/stock panel.

## Pitfalls
Too many recipes; customers that block forever (always give a patience timeout);
price exploits (cap max price by customer budget).
