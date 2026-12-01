from typing import Optional


def calculate_net_profit(
    modal_price: float,
    quantity_quintals: float,
    distance_km: float,
    cost_per_km: float = 18.0,
    explicit_transport_cost: Optional[float] = None,
) -> dict:
    """
    Computes transportation-adjusted net revenue and per-quintal profitability.
    Formulas:
      Gross Revenue = Modal Price * Quantity
      Transport Cost = explicit_transport_cost if provided else (Distance * Cost per km)
      Net Revenue = Gross Revenue - Transport Cost
      Net Revenue Per Quintal = Net Revenue / Quantity
    """
    qty = max(float(quantity_quintals), 0.01)
    dist = max(float(distance_km), 0.0)
    rate = max(float(cost_per_km), 0.0)

    if explicit_transport_cost is not None:
        transport_cost = round(max(float(explicit_transport_cost), 0.0), 2)
    else:
        transport_cost = round(dist * rate, 2)

    gross_revenue = round(float(modal_price) * qty, 2)
    net_revenue = round(gross_revenue - transport_cost, 2)
    net_profit_per_quintal = round(net_revenue / qty, 2)

    return {
        "quantity_quintals": round(qty, 2),
        "distance_km": round(dist, 2),
        "transport_cost": transport_cost,
        "gross_revenue": gross_revenue,
        "net_revenue": net_revenue,
        "net_profit_per_quintal": net_profit_per_quintal,
    }
