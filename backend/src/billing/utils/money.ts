export function rupeesToPaise(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error("Amount must be a finite non-negative number");
  }
  return Math.round((value + Number.EPSILON) * 100);
}

export function paiseToRupees(value: number): number {
  return Number((value / 100).toFixed(2));
}

export function calculateInvoiceTotals(
  items: Array<{ quantity: number; unitPrice: number; taxRate: number }>,
  discountRupees: number
) {
  const normalized = items.map((item) => {
    const lineSubtotalPaise = rupeesToPaise(item.unitPrice) * item.quantity;
    const taxPaise = Math.round((lineSubtotalPaise * item.taxRate) / 100);
    return { lineSubtotalPaise, taxPaise };
  });

  const subtotalPaise = normalized.reduce((sum, x) => sum + x.lineSubtotalPaise, 0);
  const taxPaise = normalized.reduce((sum, x) => sum + x.taxPaise, 0);
  const discountPaise = rupeesToPaise(discountRupees);

  if (discountPaise > subtotalPaise + taxPaise) {
    throw new Error("Discount cannot exceed invoice amount");
  }

  return {
    subtotalPaise,
    taxPaise,
    discountPaise,
    totalPaise: subtotalPaise + taxPaise - discountPaise,
    itemTotals: normalized,
  };
}
