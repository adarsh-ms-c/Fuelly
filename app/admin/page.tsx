"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";


type Stats = {
  totalOrders: number;
  pendingOrders: number;
  activeDeliveries: number;
  completedOrders: number;
  totalCustomers: number;
  totalPartners: number;
};

type FuelPrice = {
  fuelId: string;
  fuelName: string;
  pricePerLitre: number;
  availability: boolean;
};


type Order = {
  orderId: string;
  fuelType: string;
  quantity: number;
  fuelAmount: number;
  deliveryFee: number;
  totalAmount: number;
  status: string;
  address: string;

  latitude?: number;
  longitude?: number;

  partnerLatitude?: number;
  partnerLongitude?: number;

  createdAt: string;

  customerName?: string;
  customerPhone?: string;

  partnerName?: string;
  partnerPhone?: string;
  vehicleNumber?: string;

  paymentStatus?: string;
};


type Account = {
  token: string;
  user: {
    name: string;
    role: string;
  };
};

const emptyStats: Stats = {
  totalOrders: 0,
  pendingOrders: 0,
  activeDeliveries: 0,
  completedOrders: 0,
  totalCustomers: 0,
  totalPartners: 0,
};

const endpoint = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;

const OrderMap = dynamic(
  () => import("../components/OrderMap"),
  { ssr: false }
);
export default function AdminPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [adminName, setAdminName] = useState("Admin");
  const [account, setAccount] = useState<Account | null>(null);

  const [stats, setStats] = useState<Stats>(emptyStats);
  const [orders, setOrders] = useState<Order[]>([]);
  const [fuelPrices, setFuelPrices] = useState<FuelPrice[]>([]);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [savingFuelId, setSavingFuelId] = useState("");
  const [priceMessage, setPriceMessage] = useState("");
  const [priceError, setPriceError] = useState(false);
const [error, setError] = useState("");

const [selectedStatus, setSelectedStatus] = useState("ALL");
const [searchQuery, setSearchQuery] = useState("");
const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const signOut = useCallback(() => {
    localStorage.removeItem("fuel-account");
    router.replace("/");
  }, [router]);

  const loadDashboard = useCallback(async (token: string) => {
    if (!endpoint) {
      setError("Apps Script URL is missing. Check your .env.local file.");
      setLoading(false);
      return;
    }

    setRefreshing(true);
    setError("");

    try {
      const [dashboardResponse, ordersResponse] = await Promise.all([
        fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "text/plain;charset=utf-8",
          },
          body: JSON.stringify({
            action: "getAdminDashboard",
            token,
          }),
        }),

        fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "text/plain;charset=utf-8",
          },
          body: JSON.stringify({
            action: "getAllOrders",
            token,
          }),
        }),
      ]);

      if (!dashboardResponse.ok || !ordersResponse.ok) {
        throw new Error("Could not connect to the admin API.");
      }

      const dashboard = await dashboardResponse.json();
      const orderData = await ordersResponse.json();

      if (!dashboard.success) {
        throw new Error(
          dashboard.message || "Could not load dashboard statistics."
        );
      }

      if (!orderData.success) {
        throw new Error(
          orderData.message || "Could not load orders."
        );
      }

      setStats(dashboard.stats || emptyStats);
      setOrders(orderData.orders || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, []);

  const loadFuelPrices = useCallback(async () => {
    if (!endpoint) return;
    try {
      const response = await fetch(`${endpoint}?action=listFuel`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success || !Array.isArray(result.fuel)) {
        throw new Error(result.message || "Could not load fuel prices.");
      }
      setFuelPrices(result.fuel);
      setPriceDrafts(Object.fromEntries(result.fuel.map((fuel: FuelPrice) => [fuel.fuelId, String(fuel.pricePerLitre)])));
    } catch (err) {
      setPriceMessage(err instanceof Error ? err.message : "Could not load fuel prices.");
      setPriceError(true);
    }
  }, []);

  const saveFuelPrice = async (fuel: FuelPrice) => {
    if (!account || !endpoint || savingFuelId) return;
    const pricePerLitre = Number(priceDrafts[fuel.fuelId]);
    if (!Number.isFinite(pricePerLitre) || pricePerLitre <= 0) {
      setPriceMessage("Enter a price greater than zero.");
      setPriceError(true);
      return;
    }

    setSavingFuelId(fuel.fuelId);
    setPriceMessage("");
    setPriceError(false);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "updateFuelPrice",
          token: account.token,
          fuelId: fuel.fuelId,
          fuelName: fuel.fuelName,
          pricePerLitre,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Could not update fuel price. The Apps Script backend must support updateFuelPrice.");
      }
      setPriceMessage(result.message || `${fuel.fuelName} price updated.`);
      setFuelPrices((current) => current.map((item) => item.fuelId === fuel.fuelId ? { ...item, pricePerLitre } : item));
      setPriceDrafts((current) => ({ ...current, [fuel.fuelId]: String(pricePerLitre) }));
    } catch (err) {
      setPriceMessage(err instanceof Error ? err.message : "Could not update fuel price.");
      setPriceError(true);
    } finally {
      setSavingFuelId("");
    }
  };

  useEffect(() => {
    const savedAccount = localStorage.getItem("fuel-account");

    if (!savedAccount) {
      router.replace("/");
      return;
    }

    try {
      const parsed = JSON.parse(savedAccount) as Account;

      if (
        !parsed.token ||
        String(parsed.user?.role).toUpperCase() !== "ADMIN"
      ) {
        localStorage.removeItem("fuel-account");
        router.replace("/");
        return;
      }

      setAccount(parsed);
      setAdminName(parsed.user.name || "Admin");
      loadDashboard(parsed.token);
      loadFuelPrices();
    } catch {
      localStorage.removeItem("fuel-account");
      router.replace("/");
    }
  }, [router, loadDashboard, loadFuelPrices]);
const filteredOrders = orders.filter((order) => {
  const matchesStatus =
    selectedStatus === "ALL" ||
    order.status?.toUpperCase() === selectedStatus;

  const query = searchQuery.toLowerCase().trim();

  const matchesSearch =
    !query ||
    order.orderId?.toLowerCase().includes(query) ||
    order.customerName?.toLowerCase().includes(query) ||
    order.customerPhone?.toString().includes(query);

  return matchesStatus && matchesSearch;
});
  const formatDate = (date: string) => {
    if (!date) return "—";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return date;

    return parsedDate.toLocaleString();
  };

  const formatMoney = (amount: number) => {
    return `₹${Number(amount || 0).toLocaleString("en-IN")}`;
  };

  const statusColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case "DELIVERED":
        return "bg-green-500/15 text-green-400";
      case "PENDING":
        return "bg-yellow-500/15 text-yellow-400";
      case "ACCEPTED":
      case "PICKED_UP":
      case "ON_THE_WAY":
        return "bg-blue-500/15 text-blue-400";
      case "CANCELLED":
        return "bg-red-500/15 text-red-400";
      default:
        return "bg-slate-700 text-slate-300";
    }
  };

  if (loading) {
    return (
      <main className="fuel-dashboard min-h-screen flex items-center justify-center bg-slate-950 text-white">
        Loading admin dashboard...
      </main>
    );
  }

  return (
    <main className="fuel-dashboard min-h-screen bg-slate-950 text-white">
      <header className="border-b border-slate-800 px-6 py-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Fuel Delivery Admin</h1>
          <p className="text-sm text-slate-400">
            Management Dashboard
          </p>
        </div>

        <button
          onClick={signOut}
          className="rounded-lg bg-red-600 px-5 py-2 hover:bg-red-700"
        >
          Sign Out
        </button>
      </header>

      <section className="p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold">
              Welcome, {adminName}
            </h2>

            <p className="mt-2 text-slate-400">
              Monitor your fuel delivery operations from one place.
            </p>
          </div>

          <button
            onClick={() => {
              if (!account) return;
              loadDashboard(account.token);
              loadFuelPrices();
            }}
            disabled={refreshing}
            className="rounded-lg border border-slate-700 bg-slate-900 px-5 py-2 hover:bg-slate-800 disabled:opacity-50"
          >
            {refreshing ? "Refreshing..." : "↻ Refresh Data"}
          </button>
        </div>

        {error && (
          <div className="mt-6 rounded-lg border border-red-800 bg-red-950/50 p-4 text-red-300">
            {error}
          </div>
        )}

        {/* Dashboard Statistics */}
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { label: "Total Orders", value: stats.totalOrders },
            { label: "Pending Orders", value: stats.pendingOrders },
            { label: "Active Deliveries", value: stats.activeDeliveries },
            { label: "Completed Orders", value: stats.completedOrders },
            { label: "Total Customers", value: stats.totalCustomers },
            { label: "Delivery Partners", value: stats.totalPartners },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-slate-800 bg-slate-900 p-6"
            >
              <p className="text-slate-400">{item.label}</p>
              <p className="mt-3 text-3xl font-bold">
                {item.value}
              </p>
            </div>
          ))}
        </div>

        <section className="mt-8 rounded-xl border border-slate-800 bg-slate-900 p-6">
          <div className="mb-5">
            <h3 className="text-xl font-semibold">Fuel Prices</h3>
            <p className="mt-1 text-sm text-slate-400">Update the price per litre shown to customers.</p>
          </div>
          {priceMessage && (
            <p className={`mb-4 rounded-lg p-3 text-sm ${priceError ? "bg-red-500/10 text-red-300" : "bg-green-500/10 text-green-300"}`} role="status">
              {priceMessage}
            </p>
          )}
          {fuelPrices.length === 0 ? (
            <p className="text-sm text-slate-400">Loading fuel prices…</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {fuelPrices.map((fuel) => (
                <form
                  key={fuel.fuelId}
                  className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-700 bg-slate-950 p-4"
                  onSubmit={(event) => { event.preventDefault(); saveFuelPrice(fuel); }}
                >
                  <label className="min-w-[150px] flex-1 text-sm font-semibold">
                    {fuel.fuelName} price per litre (₹)
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={priceDrafts[fuel.fuelId] ?? ""}
                      onChange={(event) => setPriceDrafts((current) => ({ ...current, [fuel.fuelId]: event.target.value }))}
                      className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={Boolean(savingFuelId)}
                    className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {savingFuelId === fuel.fuelId ? "Saving…" : "Save price"}
                  </button>
                </form>
              ))}
            </div>
          )}
        </section>

        {/* Order Management */}
        <div className="mt-8 rounded-xl border border-slate-800 bg-slate-900 p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-xl font-semibold">
                Order Management
              </h3>
              <p className="mt-1 text-sm text-slate-400">
                View all customer orders and delivery information.
              </p>
            </div>

            <span className="rounded-full bg-slate-800 px-4 py-2 text-sm text-slate-300">
              {filteredOrders.length} Orders
            </span>
          </div>
{/* Search and Status Filters */}
<div className="mb-5 grid gap-3 md:grid-cols-2">
  <input
    type="text"
    placeholder="Search Order ID, customer name or phone..."
    value={searchQuery}
    onChange={(e) => setSearchQuery(e.target.value)}
    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-blue-500"
  />

  <select
    value={selectedStatus}
    onChange={(e) => setSelectedStatus(e.target.value)}
    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-blue-500"
  >
    <option value="ALL">All Orders</option>
    <option value="PENDING">Pending</option>
    <option value="ACCEPTED">Accepted</option>
    <option value="PICKED_UP">Picked Up</option>
    <option value="ON_THE_WAY">On the Way</option>
    <option value="DELIVERED">Delivered</option>
    <option value="CANCELLED">Cancelled</option>
  </select>
</div>
          {filteredOrders.length === 0 ? (
            <p className="py-8 text-center text-slate-400">
              No orders match your search or selected filter.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="border-b border-slate-700 text-slate-400">
                  <tr>
                    <th className="p-3">Order ID</th>
                    <th className="p-3">Customer</th>
                    <th className="p-3">Fuel</th>
                    <th className="p-3">Quantity</th>
                    <th className="p-3">Total</th>
                    <th className="p-3">Delivery Partner</th>
                    <th className="p-3">Payment</th>
                    <th className="p-3">Order Status</th>
                    <th className="p-3">Action</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredOrders.map((order) => (
                    <tr
                      key={order.orderId}
                      className="border-b border-slate-800 hover:bg-slate-800/50"
                    >
                      <td className="p-3 font-medium">
                        {order.orderId}
                      </td>

                      <td className="p-3">
                        <div>{order.customerName || "Unknown"}</div>
                        <div className="text-xs text-slate-500">
                          {order.customerPhone || "—"}
                        </div>
                      </td>

                      <td className="p-3">{order.fuelType}</td>

                      <td className="p-3">
                        {order.quantity} L
                      </td>

                      <td className="p-3 font-semibold">
                        {formatMoney(order.totalAmount)}
                      </td>

                      <td className="p-3">
                        <div>{order.partnerName || "Not assigned"}</div>
                        <div className="text-xs text-slate-500">
                          {order.vehicleNumber || ""}
                        </div>
                      </td>

                      <td className="p-3">
                        {order.paymentStatus || "Not Available"}
                      </td>

                      <td className="p-3">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium ${statusColor(
                            order.status
                          )}`}
                        >
                          {order.status}
                        </span>
                      </td>
                    <td className="p-3">
  <div>
    <button
      onClick={() => setSelectedOrder(order)}
      className="rounded-lg border border-blue-500/40 bg-blue-500/10 px-3 py-2 text-blue-300 hover:bg-blue-500/20"
    >
      View Details
    </button>
  </div>
</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {selectedOrder && (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4">
    <div className="max-h-[80dvh] w-full max-w-sm overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-3 text-white sm:p-4">
      <div className="sticky top-0 z-10 -mx-3 -mt-3 flex items-center justify-between border-b border-slate-700 bg-slate-900 px-3 py-2.5 sm:-mx-4 sm:-mt-4 sm:px-4">
        <h2 className="text-base font-bold">Order Details</h2>

        <button
          type="button"
          onClick={() => setSelectedOrder(null)}
          className="rounded-lg bg-slate-800 px-3 py-1 hover:bg-slate-700"
        >
          ✕
        </button>
      </div>

      <div className="mt-3 space-y-1.5 text-xs">
        <p><strong>Order ID:</strong> {selectedOrder.orderId}</p>
        <p><strong>Customer:</strong> {selectedOrder.customerName || "Unknown"}</p>
        <p><strong>Phone:</strong> {selectedOrder.customerPhone || "—"}</p>
        <p><strong>Fuel:</strong> {selectedOrder.fuelType}</p>
        <p><strong>Quantity:</strong> {selectedOrder.quantity} L</p>
        <p><strong>Fuel Amount:</strong> {formatMoney(selectedOrder.fuelAmount)}</p>
        <p><strong>Delivery Fee:</strong> {formatMoney(selectedOrder.deliveryFee)}</p>
        <p><strong>Total:</strong> {formatMoney(selectedOrder.totalAmount)}</p>
        <p>
  <strong>Address:</strong>{" "}
  {selectedOrder.address || "—"}
</p>

<p>
  <strong>Latitude:</strong>{" "}
  {selectedOrder.latitude ?? "Not available"}
</p>

<p>
  <strong>Longitude:</strong>{" "}
  {selectedOrder.longitude ?? "Not available"}
</p>
<div className="mt-5">
  <h3 className="mb-2 text-lg font-semibold">
    Customer Delivery Location
  </h3>
<pre className="mb-3 rounded-lg bg-slate-950 p-3 text-xs text-green-400">
  {JSON.stringify({
    partnerName: selectedOrder.partnerName,
    partnerLatitude: selectedOrder.partnerLatitude,
    partnerLongitude: selectedOrder.partnerLongitude,
  }, null, 2)}
</pre>
  <OrderMap
  latitude={selectedOrder.latitude}
  longitude={selectedOrder.longitude}
  address={selectedOrder.address}
  partnerLatitude={selectedOrder.partnerLatitude}
  partnerLongitude={selectedOrder.partnerLongitude}
  partnerName={selectedOrder.partnerName}
  pickupStationName={undefined}
  pickupStationAddress={undefined}
  pickupStationLatitude={undefined}
  pickupStationLongitude={undefined}
/>
</div>
<p>
  <strong>Delivery Partner:</strong>{" "}
  {selectedOrder.partnerName || "Not assigned"}
</p>
        <p><strong>Partner Phone:</strong> {selectedOrder.partnerPhone || "—"}</p>
        <p><strong>Vehicle:</strong> {selectedOrder.vehicleNumber || "—"}</p>
        <p><strong>Payment:</strong> {selectedOrder.paymentStatus || "Not Available"}</p>
        <p><strong>Status:</strong> {selectedOrder.status}</p>
        <p><strong>Created:</strong> {formatDate(selectedOrder.createdAt)}</p>
      </div>

      <button
        type="button"
        onClick={() => setSelectedOrder(null)}
        className="mt-6 w-full rounded-lg bg-blue-600 px-4 py-3 hover:bg-blue-700"
      >
        Close Details
      </button>
    </div>
  </div>
)}
      </section>
    </main>
  );
}
