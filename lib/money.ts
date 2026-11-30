const grouping = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export function formatPKR(amount: number) {
  if (!Number.isInteger(amount)) {
    throw new Error(`Money is whole rupees, got ${amount}`);
  }
  return `PKR ${grouping.format(amount)}`;
}

// A line's price inside a sentence: the one its jackets share, or "from" the lowest when they differ.
export function linePrice(prices: number[]) {
  const lowest = Math.min(...prices);
  return `${prices.every((price) => price === lowest) ? "" : "from "}${formatPKR(lowest)}`;
}
