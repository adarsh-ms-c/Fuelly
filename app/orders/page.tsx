
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";

const OrderMap = dynamic(
  () => import("../components/OrderMap"),
  { ssr: false }
);

type Order = {
  orderId: string;
  fuelType: string;
  quantity: number;
  fuelAmount: number;
  deliveryFee: number;
  totalAmount: number;
  status: string;
  latitude: number | string;
  longitude: number | string;
  address: string;
  pickupStationName?: string;
  pickupStationAddress?: string;
  pickupStationLatitude?: number | string;
  pickupStationLongitude?: number | string;
  stationName?: string;
  stationAddress?: string;
  stationLatitude?: number | string;
  stationLongitude?: number | string;
  createdAt?: string;
};

type OrderDetails = Order & {
  partnerName?: string;
  partnerPhone?: string;
  partnerLatitude?: number | string;
  partnerLongitude?: number | string;
};

type Account = {
  token: string;
  user: {
    role: string;
    name: string;
  };
};

const endpoint = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
const savedPickupStationsKey = "fuel-pickup-stations";

function withSavedPickupStation<T extends Order>(order: T): T {
  if (order.pickupStationLatitude != null || order.stationLatitude != null) return order;
  try {
    const saved = JSON.parse(localStorage.getItem(savedPickupStationsKey) || "{}") as Record<string, {
      name: string; address: string; latitude: number; longitude: number;
    }>;
    const station = saved[order.orderId];
    return station ? {
      ...order,
      pickupStationName: station.name,
      pickupStationAddress: station.address,
      pickupStationLatitude: station.latitude,
      pickupStationLongitude: station.longitude,
    } : order;
  } catch {
    return order;
  }
}

async function apiRequest(data: object) {
  const response = await fetch(endpoint!, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8",
    },
    body: JSON.stringify(data),
  });

  return response.json();
}

export default function CustomerOrdersPage() {
  const router = useRouter();
  

  const [account, setAccount] = useState<Account | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] =
    useState<OrderDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [message, setMessage] = useState("");

  const loadOrders = useCallback(async (token: string) => {
    try {
      const result = await apiRequest({
        action: "getMyOrders",
        token,
      });

      if (!result.success) {
        throw new Error(result.message || "Unable to load orders.");
      }

      const list = result.orders || [];
      setOrders(list);

      setSelectedOrder((current) => {
        if (!current) return null;

        const updated = list.find(
          (order: Order) => order.orderId === current.orderId
        );

        return updated
          ? withSavedPickupStation({ ...current, ...updated })
          : current;
      });

    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Something went wrong."
      );
    } finally {
      setOrdersLoaded(true);
      setLoading(false);
    }
  }, []);

  const loadOrderDetails = useCallback(
    async (orderId: string, token: string) => {
      try {
        const result = await apiRequest({
          action: "getOrderDetails",
          token,
          orderId,
        });

        if (!result.success) {
          throw new Error(result.message || "Unable to load order details.");
        }

        const order = result.order || result.details || null;
        setSelectedOrder(order ? withSavedPickupStation(order) : null);

      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "Unable to load tracking."
        );
      }
    },
    []
  );

  useEffect(() => {
    const saved = localStorage.getItem("fuel-account");

    if (!saved) {
      router.replace("/");
      return;
    }

    try {
      const parsed = JSON.parse(saved) as Account;

      if (parsed.user?.role !== "CUSTOMER") {
        router.replace("/");
        return;
      }

      setAccount(parsed);
      setLoading(false);
      loadOrders(parsed.token);

    } catch {
      localStorage.removeItem("fuel-account");
      router.replace("/");
    }
  }, [router, loadOrders]);

  useEffect(() => {
    if (!account) return;

    const interval = setInterval(() => {
      loadOrders(account.token);

      if (selectedOrder) {
        loadOrderDetails(selectedOrder.orderId, account.token);
      }
    }, 10000);

    return () => clearInterval(interval);
  }, [account, selectedOrder?.orderId, loadOrders, loadOrderDetails]);

  function selectOrder(order: Order) {
    if (!account) return;

    setMessage("");
    loadOrderDetails(order.orderId, account.token);
  }

  useEffect(() => {
  if (!account) return;

  const requestedOrderId = new URLSearchParams(
    window.location.search
  ).get("orderId");

  if (!requestedOrderId) return;
  loadOrderDetails(requestedOrderId, account.token);
}, [account, loadOrderDetails]);

  function statusLabel(status: string) {
    return status.replaceAll("_", " ");
  }

  if (loading) {
    return (
      <main className="fuel-dashboard min-h-screen bg-slate-950 p-8 text-white">
        Loading your orders...
      </main>
    );
  }

  return (
    <main className="fuel-dashboard min-h-screen bg-slate-950 px-4 py-8 text-white">
      <div className="mx-auto max-w-5xl">

        <button
          onClick={() => router.push("/")}
          className="mb-6 rounded-lg border border-white/20 px-4 py-2 hover:bg-white/10"
        >
          ← Back to Home
        </button>

        <h1 className="text-3xl font-bold">
          My Orders
        </h1>

        <p className="mt-2 text-slate-400">
          View your fuel orders and track delivery partners.
        </p>

        {message && (
          <div className="mt-5 rounded-lg bg-red-500/10 p-3 text-red-300">
            {message}
          </div>
        )}

        {orders.length === 0 && !ordersLoaded ? (
          <p className="mt-8 text-center text-slate-400">Loading your orders…</p>
        ) : orders.length === 0 ? (
          <div className="mt-8 rounded-xl border border-white/10 bg-slate-900 p-8 text-center">
            <h2 className="text-xl font-semibold">
              No orders yet
            </h2>
            <p className="mt-2 text-slate-400">
              Your fuel orders will appear here.
            </p>
            <button
              onClick={() => router.push("/")}
              className="mt-5 rounded-lg bg-blue-600 px-5 py-2 font-semibold hover:bg-blue-500"
            >
              Order Fuel
            </button>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-2">

            <section>
              <h2 className="mb-4 text-xl font-semibold">
                Order History
              </h2>

              <div className="space-y-3">
  {orders.map((order) => (
    <div
      key={order.orderId}
      className={`w-full rounded-xl border p-4 transition ${
        selectedOrder?.orderId === order.orderId
          ? "border-blue-500 bg-blue-500/10"
          : "border-white/10 bg-slate-900"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold">
          {order.fuelType}
        </span>

        <span className="rounded-full bg-blue-500/20 px-3 py-1 text-xs text-blue-300">
          {statusLabel(order.status)}
        </span>
      </div>

      <p className="mt-2 text-sm text-slate-400">
        Order ID: {order.orderId}
      </p>

      <p className="mt-1 text-sm text-slate-400">
        Quantity: {order.quantity} litre(s)
      </p>

      <p className="mt-2 font-semibold">
        ₹{order.totalAmount}
      </p>

      <button
        onClick={() => selectOrder(order)}
        className="mt-4 w-full rounded-lg bg-blue-600 px-4 py-2 font-semibold hover:bg-blue-500"
      >
        Track Order
      </button>
    </div>
  ))}
</div>
            </section>

            <section>
              <h2 className="mb-4 text-xl font-semibold">
                {selectedOrder?.status.toUpperCase() === "DELIVERED" ? "Order Details" : "Delivery Tracking"}
              </h2>

              {selectedOrder ? (
                <div className="rounded-xl border border-white/10 bg-slate-900 p-5">

                  <p className="text-sm text-slate-400">
                    Selected Order
                  </p>

                  <h3 className="mt-1 break-all font-semibold">
                    {selectedOrder.orderId}
                  </h3>

                  <div className="mt-4 rounded-lg bg-slate-800 p-4">
                    <p className="text-sm text-slate-400">
                      Current Status
                    </p>
                    <p className="mt-1 text-lg font-bold text-green-400">
                      {statusLabel(selectedOrder.status)}
                    </p>
                  </div>

                  <div className="mt-4 space-y-2 text-sm">
                    <p>
                      Fuel: {selectedOrder.fuelType}
                    </p>
                    <p>
                      Quantity: {selectedOrder.quantity} litre(s)
                    </p>
                    <p>
                      Total: ₹{selectedOrder.totalAmount}
                    </p>
                    <p>
                      Address: {selectedOrder.address}
                    </p>
                  </div>

                  {selectedOrder.partnerName && (
                    <div className="mt-4 rounded-lg bg-slate-800 p-4">
                      <h4 className="font-semibold">
                        Delivery Partner
                      </h4>
                      <p className="mt-2">
                        {selectedOrder.partnerName}
                      </p>
                      {selectedOrder.partnerPhone && (
                        <p className="mt-1 text-sm text-slate-400">
                          {selectedOrder.partnerPhone}
                        </p>
                      )}
                    </div>
                  )}

                  {["ACCEPTED", "PICKED_UP", "ON_THE_WAY"].includes(
                    selectedOrder.status
                  ) && (
                    <p className="mt-4 text-sm text-green-300">
                      Your delivery is in progress. Location refreshes every 10 seconds.
                    </p>
                  )}

                  {selectedOrder.status.toUpperCase() !== "DELIVERED" && (
                    <OrderMap
                      latitude={selectedOrder.latitude}
                      longitude={selectedOrder.longitude}
                      address={selectedOrder.address}
                      pickupStationName={selectedOrder.pickupStationName || selectedOrder.stationName}
                      pickupStationAddress={selectedOrder.pickupStationAddress || selectedOrder.stationAddress}
                      pickupStationLatitude={selectedOrder.pickupStationLatitude ?? selectedOrder.stationLatitude}
                      pickupStationLongitude={selectedOrder.pickupStationLongitude ?? selectedOrder.stationLongitude}
                      partnerLatitude={selectedOrder.partnerLatitude}
                      partnerLongitude={selectedOrder.partnerLongitude}
                      partnerName={selectedOrder.partnerName}
                    />
                  )}

                </div>
              ) : (
                <div className="rounded-xl border border-white/10 bg-slate-900 p-8 text-center text-slate-400">
                  Select an order to view its tracking details.
                </div>
              )}
            </section>

          </div>
        )}
      </div>
    </main>
  );
}
