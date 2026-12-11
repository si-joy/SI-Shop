// DELIVERY CHARGE RULE
// Inside Dhaka: ৳70 · Outside Dhaka: ৳130
export function deliveryFee(district) {
  const value = String(district).trim().toLowerCase();
  return value === "dhaka" || value === "ঢাকা"
    ? 70
    : 130;
}
