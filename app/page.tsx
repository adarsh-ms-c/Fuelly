"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";

type Fuel = { fuelId: string; fuelName: string; pricePerLitre: number; availability: boolean };
type User = { userId: string; name: string; email: string; phone: string; role: string };
type Account = { token: string; user: User };
type FuelStation = { id: string; name: string; address: string; latitude: number; longitude: number };
const FuelStationMap = dynamic(() => import("./components/FuelStationMap"), { ssr: false });

const initialFuel: Fuel[] = [
  { fuelId: "F001", fuelName: "Petrol", pricePerLitre: 105, availability: true },
  { fuelId: "F002", fuelName: "Diesel", pricePerLitre: 96, availability: true },
];
const endpoint = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
const savedPickupStationsKey = "fuel-pickup-stations";
const lastOrderStorageKey = (userId: string) => `fuel-last-order-${userId}`;

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  const paths: Record<string, React.ReactNode> = {
    pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
    arrow: <><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></>,
    drop: <><path d="M12 22a7 7 0 0 0 7-7c0-4-7-13-7-13S5 11 5 15a7 7 0 0 0 7 7Z"/><path d="M9 16a3 3 0 0 0 3 3"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
    user: <><circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/></>,
    chevron: <path d="m9 18 6-6-6-6"/>,
    plus: <><path d="M12 5v14M5 12h14"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16"/></>,
    bolt: <path d="m13 2-3 8h7l-6 12 2-9H6l7-11Z"/>,
    eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>,
    eyeOff: <><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a15.8 15.8 0 0 1-3 3.8M6.2 6.2C3.5 8 2 12 2 12s3.5 7 10 7a10.8 10.8 0 0 0 3-.4"/></>,
  };
  return <svg {...common}>{paths[name] ?? paths.drop}</svg>;
}

export default function Home() {
  const router = useRouter();
  const [fuel, setFuel] = useState<Fuel[]>(initialFuel);
  const [selectedFuel, setSelectedFuel] = useState("Petrol");
  const [quantity, setQuantity] = useState(10);
  const [address, setAddress] = useState("");
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [fuelStations, setFuelStations] = useState<FuelStation[]>([]);
  const [selectedStation, setSelectedStation] = useState<FuelStation | null>(null);
  const [stationsLoading, setStationsLoading] = useState(false);
  const [stationsError, setStationsError] = useState("");
  const [shouldLoadStations, setShouldLoadStations] = useState(false);
  const stationMapPanelRef = useRef<HTMLElement | null>(null);
  const [locationBusy, setLocationBusy] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [modal, setModal] = useState<"login" | "register" | null>(null);
  const [adminLogin, setAdminLogin] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<"CUSTOMER" | "PARTNER">("CUSTOMER");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);
  const [trackingOrderId, setTrackingOrderId] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("fuel-account");
      if (saved) {
        const parsed = JSON.parse(saved) as Account;
        setAccount(parsed);
        if (parsed.user?.userId) setTrackingOrderId(localStorage.getItem(lastOrderStorageKey(parsed.user.userId)) || "");
      }
    } catch { localStorage.removeItem("fuel-account"); }
    if (endpoint) {
      fetch(`${endpoint}?action=listFuel`).then((res) => res.json()).then((data) => {
        if (data.success && Array.isArray(data.fuel) && data.fuel.length) {
          setFuel(data.fuel);
          setSelectedFuel((current) => data.fuel.some((item: Fuel) => item.fuelName === current && item.availability) ? current : data.fuel.find((item: Fuel) => item.availability)?.fuelName ?? current);
        }
      }).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    const panel = stationMapPanelRef.current;
    if (!panel) return;
    if (typeof IntersectionObserver === "undefined") {
      const frame = window.requestAnimationFrame(() => {
        setStationsLoading(true);
        setShouldLoadStations(true);
      });
      return () => window.cancelAnimationFrame(frame);
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setStationsLoading(true);
        setStationsError("");
        setShouldLoadStations(true);
        observer.disconnect();
      }
    }, { rootMargin: "250px" });
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!shouldLoadStations) return;
    const controller = new AbortController();
    fetch("/api/fuel-stations", { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "Could not load IndianOil pumps.");
        setFuelStations(Array.isArray(result.stations) ? result.stations : []);
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setStationsError(error instanceof Error ? error.message : "Could not load IndianOil pumps.");
        setFuelStations([]);
      })
      .finally(() => { if (!controller.signal.aborted) setStationsLoading(false); });
    return () => controller.abort();
  }, [shouldLoadStations]);

  const chosenFuel = fuel.find((item) => item.fuelName === selectedFuel) ?? initialFuel[0];
  const total = useMemo(() => chosenFuel.pricePerLitre * quantity, [chosenFuel, quantity]);
  const money = (amount: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);

  function flash(message: string, error = false) {
    setNotice(message); setNoticeError(error);
    window.setTimeout(() => setNotice(""), 4500);
  }

  function locateMe() {
    if (!navigator.geolocation) { flash("Location is not available on this device.", true); return; }
    setLocationBusy(true);
    navigator.geolocation.getCurrentPosition((position) => {
      const location = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      setCoords(location);
      setAddress("Current location selected"); setLocationBusy(false);
    }, () => { setLocationBusy(false); flash("We couldn’t access your location. Enter your address instead.", true); }, { enableHighAccuracy: true, timeout: 10000 });
  }

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!address.trim()) { flash("Add a delivery address to continue.", true); return; }
    if (!selectedStation) { flash("Select an IndianOil petrol pump on the map to continue.", true); return; }
    if (!coords) { flash("Use your location so we can pin your delivery point on the map.", true); return; }
    if (endpoint && !account) { setModal("login"); flash("Log in to place your order.", true); return; }
    setBusy(true);
    if (endpoint) {
      try {
        const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({
          action: "createOrder",
          token: account?.token,
          fuelType: selectedFuel,
          quantity,
          address: address.trim(),
          ...(coords ?? {}),
          customerLatitude: coords.latitude,
          customerLongitude: coords.longitude,
          pickupStation: selectedStation,
          pickupStationId: selectedStation.id,
          pickupStationName: selectedStation.name,
          pickupStationBrand: "IndianOil",
          pickupStationAddress: selectedStation.address,
          pickupStationLatitude: selectedStation.latitude,
          pickupStationLongitude: selectedStation.longitude,
          stationName: selectedStation.name,
          stationAddress: selectedStation.address,
          stationLatitude: selectedStation.latitude,
          stationLongitude: selectedStation.longitude,
          deliveryFee: 30,
          deliveryFeeFixed: 30,
          deliveryFeeCalculation: "FIXED",
        }) });
        const result = await response.json();
        if (!result.success) throw new Error(result.message || "Could not place your order.");

const newOrderId = result.order?.orderId;
if (newOrderId) {
  setTrackingOrderId(newOrderId);
  if (account?.user.userId) localStorage.setItem(lastOrderStorageKey(account.user.userId), newOrderId);
}
if (newOrderId) {
  try {
    const savedStations = JSON.parse(localStorage.getItem(savedPickupStationsKey) || "{}") as Record<string, FuelStation>;
    savedStations[newOrderId] = selectedStation;
    localStorage.setItem(savedPickupStationsKey, JSON.stringify(savedStations));
  } catch { /* Tracking can still use the station details returned by the server. */ }
}
flash(`Order ${newOrderId ?? "placed"} is on its way to our partner network.`);
        setAddress(""); setCoords(null); setSelectedStation(null);
      } catch (error) { flash(error instanceof Error ? error.message : "Something went wrong.", true); }
    } else {
      flash("Your order is ready. Connect your Apps Script endpoint to send it to the delivery team.");
    }
    setBusy(false);
  }

  async function submitAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = Object.fromEntries(form.entries());
    setBusy(true);
    if (!endpoint) { setBusy(false); flash("Add NEXT_PUBLIC_APPS_SCRIPT_URL to connect account sign in.", true); return; }
    try {
      const action = modal === "register" ? role === "PARTNER" ? "registerPartner" : "registerUser" : "loginUser";
      const identifier = String(values.identifier ?? values.email ?? "");
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action, ...values, ...(modal === "login" ? { identifier } : {}) }) });
      const result = await response.json();
      if (!result.success) throw new Error(result.message || "Could not complete that request.");
      if (modal === "login") {
        if (adminLogin && String(result.user?.role).toUpperCase() !== "ADMIN") {
          fetch(endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "logoutUser", token: result.token }) }).catch(() => undefined);
          throw new Error("This account does not have admin access.");
        }
        const next = { token: result.token, user: result.user } as Account;
        setAccount(next); localStorage.setItem("fuel-account", JSON.stringify(next));
        if (next.user?.userId) setTrackingOrderId(localStorage.getItem(lastOrderStorageKey(next.user.userId)) || "");
        const loggedInRole = String(result.user?.role).toUpperCase();

if (loggedInRole === "ADMIN") {
  router.push("/admin");
} else if (loggedInRole === "PARTNER") {
  router.push("/partner");
}
      }
      setAdminLogin(false);
      setModal(null); flash(modal === "login" ? `Welcome back, ${result.user?.name ?? "there"}.` : "Account created. You can now log in.");
    } catch (error) { flash(error instanceof Error ? error.message : "Something went wrong.", true); }
    setBusy(false);
  }

  function logout() {
    if (endpoint && account) fetch(endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "logoutUser", token: account.token }) }).catch(() => undefined);
    localStorage.removeItem("fuel-account"); setAccount(null); setTrackingOrderId(""); flash("You’re signed out.");
  }

  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#home" aria-label="Indian Oil Fuelly home"><span className="brand-mark"><Icon name="drop" size={21} /></span><span className="brand-name">Indian Oil <span className="brand-light">Fuelly</span></span></a>
        <button className="mobile-menu" aria-label="Toggle menu" onClick={() => setMobileMenu(!mobileMenu)}><Icon name="menu" /></button>
        <nav className={mobileMenu ? "nav-links nav-open" : "nav-links"}>
          <a href="#how-it-works" onClick={() => setMobileMenu(false)}>How it works</a><a href="#fuel-prices" onClick={() => setMobileMenu(false)}>Fuel prices</a><a href="#why-fuelly" onClick={() => setMobileMenu(false)}>Why Fuelly</a>
        </nav>
        <div className="header-actions">{account ? <><span className="welcome-user">Hi, {account.user.name.split(" ")[0]}</span><button className="text-button" onClick={logout}>Sign out</button><button className="text-button admin-tab" onClick={() => { setAdminLogin(true); setModal("login"); }}>Admin login</button><a className="button button-dark button-small" href="#order">Get fuel <Icon name="arrow" size={16} /></a></> : <><button className="text-button" onClick={() => { setAdminLogin(false); setModal("login"); }}>Log in</button><button className="text-button admin-tab" onClick={() => { setAdminLogin(true); setModal("login"); }}>Admin login</button><a className="button button-dark button-small" href="#order">Get fuel <Icon name="arrow" size={16} /></a></>}</div>
      </header>

      <section className="hero" id="home">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> FUEL, DELIVERED DIFFERENTLY</div>
          <h1>Out of fuel?<br />We’ll bring it<br /><span>to you.</span></h1>
          <p className="hero-description">Stranded on the road? Order quality fuel to your exact location and get back to your journey without the long walk to a station.</p>
          <div className="hero-points"><span><span className="point-check"><Icon name="check" size={13} /></span>Safe &amp; certified</span><span><span className="point-check"><Icon name="check" size={13} /></span>At your convenience</span></div>
          <a className="hero-scroll" href="#order">Get fuel delivered <Icon name="arrow" size={17} /></a>
        </div>
        <div className="hero-art" aria-label="Illustration of a car being refueled at the roadside">
          <div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><span className="art-spark spark-one">✳</span><span className="art-spark spark-two">✳</span><span className="art-spark spark-three">·</span>
          <div className="art-label"><span className="label-icon"><Icon name="pin" size={16} /></span><span><strong>Help at your location</strong><small>Fast roadside delivery</small></span></div>
          <img className="van-illustration" src="/fuel-delivery-banner.svg" alt="Fuel delivery truck bringing fuel to a car" />
          <div className="art-caption"><span className="caption-live"/> YOUR FUEL. YOUR PLACE. YOUR TIME.</div>
        </div>
        <div className="hero-bottom"><span>01 / 03</span><span className="bottom-rule"/><span>MADE FOR THE WAY YOU MOVE</span></div>
      </section>

      <section className="order-section" id="order">
        <div className="section-heading"><div><div className="eyebrow dark-eyebrow">A BETTER KIND OF PIT STOP</div><h2>Let’s get you <span>moving.</span></h2></div><p>Four quick details. One less errand<br className="desktop-break" /> on your list today.</p></div>
        <div className="order-card">
          <form className="order-form" onSubmit={placeOrder}>
            <div className="form-topline"><span><span className="status-dot"/> READY WHEN YOU ARE</span><span className="secure-note"><Icon name="shield" size={15}/> SECURE CHECKOUT</span></div>
            <label className="field-label" htmlFor="fuel">01 <span>Choose your fuel</span></label>
            <div className="fuel-options" id="fuel">{fuel.filter((item) => item.availability).map((item) => <button className={`fuel-option ${selectedFuel === item.fuelName ? "fuel-selected" : ""}`} key={item.fuelId} type="button" onClick={() => setSelectedFuel(item.fuelName)}><span className="fuel-icon"><Icon name="drop" size={20}/></span><span className="fuel-info"><strong>{item.fuelName}</strong><small>{money(item.pricePerLitre)} <em>/ litre</em></small></span><span className="radio-dot"/></button>)}</div>
            <div className="quantity-row"><label className="field-label" htmlFor="quantity">02 <span>How much do you need?</span></label><div className="quantity-control"><button type="button" aria-label="Decrease quantity" onClick={() => setQuantity(Math.max(1, quantity - 1))}><span>−</span></button><input id="quantity" type="number" min="1" max="100" value={quantity} onChange={(event) => setQuantity(Math.min(100, Math.max(1, Number(event.target.value) || 1)))} /><span className="litres">LITRES</span><button type="button" aria-label="Increase quantity" onClick={() => setQuantity(Math.min(100, quantity + 1))}><Icon name="plus" size={16}/></button></div></div>
            <label className="field-label address-label" htmlFor="address">03 <span>Where should we meet you?</span></label>
            <div className="address-control"><Icon name="pin" size={18}/><input id="address" placeholder="Enter delivery address" value={address} onChange={(event) => { setAddress(event.target.value); setCoords(null); }} required/><button type="button" onClick={locateMe} disabled={locationBusy}><span className="locate-icon"><Icon name="pin" size={14}/></span>{locationBusy ? "LOCATING" : "USE MY LOCATION"}</button></div>
            {coords && <div className="location-confirmed"><Icon name="check" size={13}/> Delivery point pinned</div>}
            <div className="order-total"><div><span>Fuel subtotal</span><small>Flat delivery charge: ₹30</small></div><strong>{money(total)}</strong></div>
            <button className="button button-dark order-submit" type="submit" disabled={busy || !fuel.some((item) => item.availability)}>{busy ? "ONE MOMENT…" : "Continue to delivery"}<span className="submit-arrow"><Icon name="arrow" size={19}/></span></button>
            <button className="track-order-button" type="button" onClick={() => router.push(trackingOrderId ? `/orders?orderId=${encodeURIComponent(trackingOrderId)}` : "/orders")}>
              Track your order <Icon name="arrow" size={17}/>
            </button>
            <p className="form-disclaimer"><Icon name="shield" size={14}/> Delivery charge is calculated after a partner accepts the order.</p>
          </form>
          <aside ref={stationMapPanelRef} className="station-map-panel"><div className="station-map-heading"><div><span className="aside-kicker">SELECT A PUMP</span><h3>IndianOil <em>stations</em></h3></div><span className="station-count">{fuelStations.length || (stationsLoading ? "…" : "0")}</span></div><p className="station-map-copy">Choose an IndianOil petrol pump by clicking its marker. Select a pump before placing your order.</p>{!shouldLoadStations || stationsLoading ? <div className="station-map-placeholder"><span>{stationsLoading ? "Loading IndianOil petrol pumps across India…" : "Map will load when you reach this section…"}</span></div> : stationsError ? <p className="station-map-error">{stationsError}</p> : <FuelStationMap latitude={coords?.latitude} longitude={coords?.longitude} stations={fuelStations} selectedStationId={selectedStation?.id ?? ""} onSelectStation={setSelectedStation} />}{selectedStation && <div className="selected-station-card"><div className="selected-station-heading"><strong>Selected pump</strong><button type="button" onClick={() => setSelectedStation(null)} aria-label="Remove selected pump">Remove</button></div><span>{selectedStation.name}</span>{selectedStation.address && <small>{selectedStation.address}</small>}</div>}{!coords && <p className="station-map-status">Use “Use my location” to show your location on the map.</p>}</aside>
        </div>
        <div className="order-reassurance"><span><Icon name="shield" size={16}/> Trusted, certified fuel</span><i/><span><Icon name="clock" size={16}/> Delivery on your schedule</span><i/><span><Icon name="bolt" size={16}/> Simple from start to finish</span></div>
      </section>

      <section className="prices-section" id="fuel-prices"><div className="prices-inner"><div><div className="eyebrow dark-eyebrow">A CLEARER WAY TO FILL UP</div><h2>Today’s fuel <span>prices.</span></h2><p className="prices-intro">Know what you’ll pay before we set off. No guesswork, no awkward surprises.</p><a className="inline-link" href="#order">Place an order <Icon name="arrow" size={17}/></a></div><div className="price-list">{fuel.map((item, index) => <div className="price-row" key={item.fuelId}><span className="price-number">0{index + 1}</span><span className="price-drop"><Icon name="drop" size={18}/></span><span className="price-name">{item.fuelName}<small>{item.availability ? "Available for delivery" : "Temporarily unavailable"}</small></span><strong>{money(item.pricePerLitre)}<small>/ litre</small></strong></div>)}<p className="price-note">Fuel subtotal shown per litre. Flat delivery charge: ₹30.</p></div></div></section>

      <section className="how-section" id="how-it-works"><div className="eyebrow dark-eyebrow">THOUGHTFULLY SIMPLE</div><h2>Three steps. <span>That’s it.</span></h2><div className="steps-grid"><div className="step"><span className="step-no">01</span><div className="step-icon"><Icon name="drop" size={23}/></div><h3>Pick your fuel</h3><p>Choose the type and amount that’s right for you.</p></div><div className="step-connector"/><div className="step"><span className="step-no">02</span><div className="step-icon"><Icon name="pin" size={23}/></div><h3>Set your spot</h3><p>Tell us where you are and we’ll come to you.</p></div><div className="step-connector"/><div className="step"><span className="step-no">03</span><div className="step-icon"><Icon name="bolt" size={23}/></div><h3>Back on your way</h3><p>Your fuel arrives. Your day keeps moving.</p></div></div></section>

      <section className="partner-banner" id="why-fuelly"><div className="partner-icon"><Icon name="user" size={23}/></div><div><div className="eyebrow">FOR THE ONES WHO KEEP US MOVING</div><h2>Make your miles <em>matter.</em></h2><p>Join our delivery partner network and work on your own schedule.</p></div><button className="button button-light" onClick={() => { setRole("PARTNER"); setModal("register"); }}>Become a partner <Icon name="arrow" size={17}/></button><span className="partner-decoration">✳</span></section>

      <footer className="site-footer"><a className="brand footer-brand" href="#home"><span className="brand-mark"><Icon name="drop" size={18}/></span><span className="brand-name">Indian Oil <span className="brand-light">Fuelly</span></span></a><span>More time for the things that move you.</span><span className="footer-right">© 2026 Indian Oil Fuelly <i/> MADE FOR YOUR EVERYDAY</span></footer>

      {notice && (
  <div className={`toast ${noticeError ? "toast-error" : ""}`} role="status">
    <span className="toast-mark">
      <Icon name={noticeError ? "bolt" : "check"} size={16} />
    </span>
    {notice}

    {!noticeError && trackingOrderId && (
      <button onClick={() => router.push(`/orders?orderId=${encodeURIComponent(trackingOrderId)}`)}>
        Track Order
      </button>
    )}

    <button aria-label="Dismiss" onClick={() => setNotice("")}>×</button>
  </div>
)} {modal && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setModal(null); setAdminLogin(false); } }}><section className="account-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><button className="modal-close" aria-label="Close" onClick={() => { setModal(null); setAdminLogin(false); }}>×</button><div className="modal-brand"><span className="brand-mark"><Icon name="drop" size={18}/></span> Indian Oil Fuelly</div><div className="eyebrow dark-eyebrow">{adminLogin ? "ADMINISTRATOR ACCESS" : modal === "login" ? "GOOD TO HAVE YOU BACK" : role === "PARTNER" ? "JOIN OUR DELIVERY NETWORK" : "YOUR NEXT ERRAND, SORTED"}</div><h2 id="modal-title">{adminLogin ? "Admin sign in." : modal === "login" ? "Welcome back." : role === "PARTNER" ? "Let’s get moving." : "Make life a little easier."}</h2><p className="modal-copy">{adminLogin ? "Sign in with your administrator account to manage Indian Oil Fuelly." : modal === "login" ? "Log in to manage your fuel deliveries." : role === "PARTNER" ? "Create your partner account and deliver on your own schedule." : "Create an account to get fuel delivered when you need it."}</p>
        {modal === "register" && role === "CUSTOMER" && <button className="partner-switch" onClick={() => setRole("PARTNER")}>Want to deliver with us? <strong>Join as a partner <Icon name="arrow" size={14}/></strong></button>}
        {modal === "register" && role === "PARTNER" && <button className="partner-switch" onClick={() => setRole("CUSTOMER")}>Signing up for deliveries? <strong>Customer account <Icon name="arrow" size={14}/></strong></button>}
        <form className="account-form" onSubmit={submitAccount}>{modal === "register" && <><label>Full name<input name="name" placeholder="Your name" required autoComplete="name"/></label><label>Phone number<input name="phone" placeholder="10-digit mobile number" required autoComplete="tel"/></label></>}<label>{modal === "login" ? "Email or phone" : "Email address"}<input name={modal === "login" ? "identifier" : "email"} placeholder={modal === "login" ? "you@example.com or phone" : "you@example.com"} required autoComplete={modal === "login" ? "username" : "email"}/></label>{modal === "register" && role === "PARTNER" && <label>Vehicle number<input name="vehicleNumber" placeholder="e.g. KA 01 AB 1234" required/></label>}<label>Password<span className="password-input-wrap"><input name="password" type={showPassword ? "text" : "password"} placeholder={modal === "register" ? "At least 8 characters" : "Your password"} minLength={modal === "register" ? 8 : undefined} required autoComplete={modal === "login" ? "current-password" : "new-password"}/><button className="password-visibility" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}><Icon name={showPassword ? "eyeOff" : "eye"} size={17}/></button></span></label><button className="button button-dark modal-submit" disabled={busy}>{busy ? "PLEASE WAIT…" : adminLogin ? "Admin log in" : modal === "login" ? "Log in" : "Create account"}<Icon name="arrow" size={17}/></button></form>{!adminLogin && <p className="modal-switch">{modal === "login" ? "New to Fuelly?" : "Already have an account?"} <button onClick={() => { setAdminLogin(false); setModal(modal === "login" ? "register" : "login"); }}>{modal === "login" ? "Create an account" : "Log in"}</button></p>}
      </section></div>}
    </main>
  );
}
