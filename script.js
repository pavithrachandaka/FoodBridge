const main = document.getElementById("main");
const sidebar = document.getElementById("sidebar");

// Seed NGOs for prototype (fixed nearby NGOs for demo)
const seededNGOs = [
  { id: "ngo-1", name: "Helping Hands", location: "Downtown", coords: { lat: 17.4399, lng: 78.4983 } },
  { id: "ngo-2", name: "Food For All", location: "Uptown", coords: { lat: 17.4446, lng: 78.4661 } },
  { id: "ngo-3", name: "Care & Share", location: "Midtown", coords: { lat: 17.4230, lng: 78.4760 } },
];

// Load/Save helpers
const storage = {
  save(key, value) { localStorage.setItem(key, JSON.stringify(value)); },
  load(key, fallback) {
    try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v ?? fallback; } catch { return fallback; }
  }
};

// Global app state
let state = storage.load("fb_state", {
  screen: "onboard",
  onboardIdx: 0,
  role: "",
  users: { donors: [], ngos: [] },
  session: null, // {role, email}
  donor: {},
  ngo: {},
  donations: [], // {id, foodName, expiry, number, location, photoName, by:{role,email}, status, claimedBy}
  notifications: [],
  ngos: seededNGOs,
});

function persist() { storage.save("fb_state", state); }

// Utility: generate id
function uid(prefix) { return `${prefix}-${Math.random().toString(36).slice(2,9)}`; }

// Utility: open Google Maps
function openMapsSearch(query) {
  window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`, "_blank");
}
function openMapsDirections(fromText, toText) {
  window.open(`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(fromText)}&destination=${encodeURIComponent(toText)}&travelmode=driving`, "_blank");
}

// UI: toast helper
function showToast(message) {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();
  const t = document.createElement('div');
  t.className = 'toast fade-up';
  t.textContent = message;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

// Sidebar
function renderSidebar(options) {
  sidebar.innerHTML = "";
  options.forEach(opt => {
    const btn = document.createElement("button");
    btn.textContent = opt;
    btn.onclick = () => handleSidebar(opt);
    sidebar.appendChild(btn);
  });
  // Append Sign Out when logged in
  if (state.session && state.role) {
    const spacer = document.createElement('div');
    spacer.style.flex = '1';
    sidebar.appendChild(spacer);
    const signBtn = document.createElement('button');
    signBtn.textContent = 'Sign Out';
    signBtn.className = 'signout-btn';
    signBtn.onclick = () => {
      state.session = null;
      state.role = "";
      // keep registered users, but clear in-memory role data
      state.donor = {};
      state.ngo = {};
      persist();
      renderLogin();
    };
    sidebar.appendChild(signBtn);
  }
}

function handleSidebar(opt) {
  if (state.role === "donor") {
    if (opt === "Dashboard") renderDonorDashboard();
    if (opt === "Donate Food") renderDonateFood();
    if (opt === "Donation History") renderDonorHistory();
    if (opt === "Check Status") renderDonorStatus();
    if (opt === "Notifications") renderNotifications();
    if (opt === "Profile") renderDonorProfile();
  } else if (state.role === "ngo") {
    if (opt === "Dashboard") renderNGODashboard();
    if (opt === "Available Donations") renderNGOAvailable();
    if (opt === "Donation History") renderNGOHistory();
    if (opt === "Notifications") renderNotifications();
    if (opt === "Profile") renderNGOProfile();
  } else if (state.role === "guest") {
    if (opt === "Dashboard") renderGuestDashboard();
    if (opt === "Donate Food") renderDonateFood();
    if (opt === "Check Status") renderDonorStatus();
  }
}

// Onboarding
const OnboardingScreens = [
  { title: "Welcome to FoodBridge", desc: "Reduce food waste and help the needy with AI-powered connections." },
  { title: "Donor", desc: "Donate surplus food and track its journey to those in need." },
  { title: "NGO", desc: "Find and accept donations, serve communities efficiently." },
  { title: "Guest", desc: "Donate food instantly as a guest and make a difference." },
];

function renderOnboard() {
  sidebar.innerHTML = "";
  const data = OnboardingScreens[state.onboardIdx];
  main.innerHTML = `
    <div class="screen active">
      <h2>${data.title}</h2>
      <p>${data.desc}</p>
      <div class="onboard-progress">
        ${OnboardingScreens.map((_, i) => `<span class="${i === state.onboardIdx ? "active" : ""}"></span>`).join("")}
      </div>
      <button id="nextOnboard">${state.onboardIdx < OnboardingScreens.length - 1 ? "Next" : "Get Started"}</button>
    </div>
  `;
  document.getElementById("nextOnboard").onclick = () => {
    if (state.onboardIdx < OnboardingScreens.length - 1) {
      state.onboardIdx++;
      persist();
      renderOnboard();
    } else {
      state.screen = "login";
      persist();
      renderLogin();
    }
  };
}

// Auth helpers
function saveUser(role, user) {
  const normalizedEmail = (user.email || "").trim().toLowerCase();
  const normalizedUser = { ...user, email: normalizedEmail };
  if (role === "donor") state.users.donors = [...state.users.donors.filter(u => (u.email || "").trim().toLowerCase() !== normalizedEmail), normalizedUser];
  if (role === "ngo") state.users.ngos = [...state.users.ngos.filter(u => (u.email || "").trim().toLowerCase() !== normalizedEmail), normalizedUser];
  persist();
}
function findUser(role, email, password) {
  const list = role === "donor" ? state.users.donors : state.users.ngos;
  const e = (email || "").trim().toLowerCase();
  return list.find(u => (u.email || "").trim().toLowerCase() === e && u.password === password);
}

// Login / Register
function renderLogin() {
  sidebar.innerHTML = "";
  main.innerHTML = `
    <div class="login">
      <h2>Login to FoodBridge</h2>
      <button id="registerBtn">Register</button>
      <button id="guestBtn">Continue as Guest</button>
      <button id="signInBtn">Sign In</button>
    </div>
  `;
  document.getElementById("registerBtn").onclick = renderRoleSelect;
  document.getElementById("guestBtn").onclick = () => {
    state.role = "guest";
    state.session = { role: "guest", email: null };
    persist();
    renderSidebar(["Dashboard", "Donate Food", "Check Status"]);
    renderGuestDashboard();
  };
  document.getElementById("signInBtn").onclick = renderSignIn;
}

function renderRoleSelect() {
  sidebar.innerHTML = "";
  main.innerHTML = `
    <div class="role-select">
      <h2>Select Your Role</h2>
      <button id="donorRole">Donor</button>
      <button id="ngoRole">NGO</button>
    </div>
  `;
  document.getElementById("donorRole").onclick = renderDonorRegister;
  document.getElementById("ngoRole").onclick = renderNGORegister;
}

function renderDonorRegister() {
  sidebar.innerHTML = "";
  main.innerHTML = `
    <div class="register">
      <h2>Donor Registration</h2>
      <input id="donorName" placeholder="Name" />
      <input id="donorEmail" placeholder="Email" />
      <input id="donorPass" type="password" placeholder="Password" />
      <input id="donorNumber" placeholder="Phone Number" />
      <div>
        <button id="donorCurrentLoc">Use Current Location (AI)</button>
        <button id="donorSearchLoc">Search Location (AI)</button>
      </div>
      <div id="donorLocText"></div>
      <button id="donorRegBtn">Register</button>
    </div>
  `;
  document.getElementById("donorCurrentLoc").onclick = async () => {
    // Require basic credentials first
    const nameVal = document.getElementById("donorName").value.trim();
    const emailVal = document.getElementById("donorEmail").value.trim();
    const passVal = document.getElementById("donorPass").value;
    const numVal = document.getElementById("donorNumber").value.trim();
    if (!nameVal || !/.+@.+\..+/.test(emailVal) || !passVal || numVal.replace(/\D/g,'').length < 8) {
      showToast('Fill name, valid email, password, and phone first.');
      return;
    }
    const locText = document.getElementById("donorLocText");
    locText.textContent = "Detecting current location...";
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(pos => {
        const { latitude, longitude } = pos.coords;
        state.donor.location = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
        locText.textContent = `Selected: ${state.donor.location}`;
        persist();
      }, () => {
        state.donor.location = "Current Location (AI)";
        locText.textContent = `Selected: ${state.donor.location}`;
        persist();
      });
    } else {
      state.donor.location = "Current Location (AI)";
      locText.textContent = `Selected: ${state.donor.location}`;
      persist();
    }
  };
  document.getElementById("donorSearchLoc").onclick = () => {
    // Require basic credentials first
    const nameVal = document.getElementById("donorName").value.trim();
    const emailVal = document.getElementById("donorEmail").value.trim();
    const passVal = document.getElementById("donorPass").value;
    const numVal = document.getElementById("donorNumber").value.trim();
    if (!nameVal || !/.+@.+\..+/.test(emailVal) || !passVal || numVal.replace(/\D/g,'').length < 8) {
      showToast('Fill name, valid email, password, and phone first.');
      return;
    }
    openMapsSearch("NGOs near me");
    state.donor.location = "Search Location (AI)";
    document.getElementById("donorLocText").textContent = `Selected: ${state.donor.location}`;
    persist();
  };
  document.getElementById("donorRegBtn").onclick = () => {
    const nameEl = document.getElementById("donorName");
    const emailEl = document.getElementById("donorEmail");
    const passEl = document.getElementById("donorPass");
    const numberEl = document.getElementById("donorNumber");

    // Reset errors
    [nameEl, emailEl, passEl, numberEl].forEach(el => el.classList.remove('error'));

    const name = nameEl.value.trim();
    const email = emailEl.value.trim().toLowerCase();
    const password = passEl.value;
    const number = numberEl.value.trim();
    const location = (state.donor.location || '').toString().trim();

    // Validate
    let hasError = false;
    const emailOk = /.+@.+\..+/.test(email);
    const phoneOk = number.replace(/\D/g, '').length >= 8;
    if (!name) { nameEl.classList.add('error'); hasError = true; }
    if (!email || !emailOk) { emailEl.classList.add('error'); hasError = true; }
    if (!password || password.length < 4) { passEl.classList.add('error'); hasError = true; }
    if (!number || !phoneOk) { numberEl.classList.add('error'); hasError = true; }
    if (!location) { showToast('Select location: Use Current or Search Location'); hasError = true; }
    if (hasError) { showToast('Give valid credentials'); return; }

    state.donor.name = name;
    state.donor.email = email;
    state.donor.number = number;
    saveUser("donor", { ...state.donor, password });
    state.role = "donor";
    state.session = { role: "donor", email: state.donor.email };
    persist();
    renderSidebar(["Dashboard", "Donate Food", "Donation History", "Check Status", "Notifications", "Profile"]);
    renderDonorDashboard();
  };
}

function renderNGORegister() {
  sidebar.innerHTML = "";
  main.innerHTML = `
    <div class="register">
      <h2>NGO Registration</h2>
      <input id="ngoOrg" placeholder="Organisation Name" />
      <input id="ngoName" placeholder="Contact Name" />
      <input id="ngoEmail" placeholder="Email" />
      <input id="ngoPass" type="password" placeholder="Password" />
      <input id="ngoNumber" placeholder="Phone Number" />
      <div>
        <button id="ngoCurrentLoc">Use Current Location (AI)</button>
        <button id="ngoSearchLoc">Search Location (AI)</button>
      </div>
      <div id="ngoLocText"></div>
      <button id="ngoRegBtn">Register</button>
    </div>
  `;
  document.getElementById("ngoCurrentLoc").onclick = () => {
    // Require basic credentials first
    const orgVal = document.getElementById("ngoOrg").value.trim();
    const nameVal = document.getElementById("ngoName").value.trim();
    const emailVal = document.getElementById("ngoEmail").value.trim();
    const passVal = document.getElementById("ngoPass").value;
    const numVal = document.getElementById("ngoNumber").value.trim();
    if (!orgVal || !nameVal || !/.+@.+\..+/.test(emailVal) || !passVal || numVal.replace(/\D/g,'').length < 8) {
      showToast('Fill organisation, name, valid email, password, and phone first.');
      return;
    }
    const locText = document.getElementById("ngoLocText");
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(pos => {
        const { latitude, longitude } = pos.coords;
        state.ngo.location = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
        locText.textContent = `Selected: ${state.ngo.location}`;
        persist();
      }, () => {
        state.ngo.location = "Current Location (AI)";
        locText.textContent = `Selected: ${state.ngo.location}`;
        persist();
      });
    } else {
      state.ngo.location = "Current Location (AI)";
      document.getElementById("ngoLocText").textContent = `Selected: ${state.ngo.location}`;
      persist();
    }
  };
  document.getElementById("ngoSearchLoc").onclick = () => {
    // Require basic credentials first
    const orgVal = document.getElementById("ngoOrg").value.trim();
    const nameVal = document.getElementById("ngoName").value.trim();
    const emailVal = document.getElementById("ngoEmail").value.trim();
    const passVal = document.getElementById("ngoPass").value;
    const numVal = document.getElementById("ngoNumber").value.trim();
    if (!orgVal || !nameVal || !/.+@.+\..+/.test(emailVal) || !passVal || numVal.replace(/\D/g,'').length < 8) {
      showToast('Fill organisation, name, valid email, password, and phone first.');
      return;
    }
    openMapsSearch("Donor locations nearby");
    state.ngo.location = "Search Location (AI)";
    document.getElementById("ngoLocText").textContent = `Selected: ${state.ngo.location}`;
    persist();
  };
  document.getElementById("ngoRegBtn").onclick = () => {
    const orgEl = document.getElementById("ngoOrg");
    const nameEl = document.getElementById("ngoName");
    const emailEl = document.getElementById("ngoEmail");
    const passEl = document.getElementById("ngoPass");
    const numberEl = document.getElementById("ngoNumber");

    // Reset errors
    [orgEl, nameEl, emailEl, passEl, numberEl].forEach(el => el.classList.remove('error'));

    const org = orgEl.value.trim();
    const name = nameEl.value.trim();
    const email = emailEl.value.trim().toLowerCase();
    const password = passEl.value;
    const number = numberEl.value.trim();
    const location = (state.ngo.location || '').toString().trim();

    let hasError = false;
    const emailOk = /.+@.+\..+/.test(email);
    const phoneOk = number.replace(/\D/g, '').length >= 8;
    if (!org) { orgEl.classList.add('error'); hasError = true; }
    if (!name) { nameEl.classList.add('error'); hasError = true; }
    if (!email || !emailOk) { emailEl.classList.add('error'); hasError = true; }
    if (!password || password.length < 4) { passEl.classList.add('error'); hasError = true; }
    if (!number || !phoneOk) { numberEl.classList.add('error'); hasError = true; }
    if (!location) { showToast('Select location: Use Current or Search Location'); hasError = true; }
    if (hasError) { showToast('Give valid credentials'); return; }

    state.ngo.org = org;
    state.ngo.name = name;
    state.ngo.email = email;
    state.ngo.number = number;
    saveUser("ngo", { ...state.ngo, password });
    state.role = "ngo";
    state.session = { role: "ngo", email: state.ngo.email };
    persist();
    renderSidebar(["Dashboard", "Available Donations", "Donation History", "Notifications", "Profile"]);
    renderNGODashboard();
  };
}

function renderSignIn() {
  sidebar.innerHTML = "";
  main.innerHTML = `
    <div class="login">
      <h2>Sign In</h2>
      <input id="signEmail" placeholder="Email" />
      <input id="signPass" type="password" placeholder="Password" />
      <div>
        <button id="signAsDonor">Sign In as Donor</button>
        <button id="signAsNGO">Sign In as NGO</button>
      </div>
      <div id="signError" style="color:#b00020;margin-top:8px;"></div>
    </div>
  `;
  const doSign = (role) => {
    const email = document.getElementById("signEmail").value.trim().toLowerCase();
    const pass = document.getElementById("signPass").value;
    const user = findUser(role, email, pass);
    if (!user) {
      document.getElementById("signError").textContent = "Invalid email or password. If you registered before the latest update, please re-register or clear localStorage.";
      return;
    }
    state.session = { role, email };
    state.role = role;
    if (role === "donor") state.donor = { name: user.name, email: user.email, number: user.number, location: user.location };
    if (role === "ngo") state.ngo = { org: user.org, name: user.name, email: user.email, number: user.number, location: user.location };
    persist();
    if (role === "donor") {
      renderSidebar(["Dashboard", "Donate Food", "Donation History", "Check Status", "Notifications", "Profile"]);
      renderDonorDashboard();
    } else {
      renderSidebar(["Dashboard", "Available Donations", "Donation History", "Notifications", "Profile"]);
      renderNGODashboard();
    }
  };
  document.getElementById("signAsDonor").onclick = () => doSign("donor");
  document.getElementById("signAsNGO").onclick = () => doSign("ngo");
}

// Donor views
function renderDonorDashboard() {
  main.innerHTML = `
    <div class="dashboard">
      <h2>Welcome, ${state.donor.name || "Donor"}!</h2>
      <button id="donateFoodBtn">Donate Food</button>
      <h3>Donation History</h3>
      ${state.donations.length === 0 ? "<p>No donations yet.</p>" : `<ul>${state.donations.map(d => `<li>${d.foodName} - ${d.expiry}</li>`).join("")}</ul>`}
      <h3>Notifications</h3>
      <ul>${state.notifications.map(n => `<li>${n}</li>`).join("")}</ul>
    </div>
  `;
  document.getElementById("donateFoodBtn").onclick = renderDonateFood;
}

function renderDonateFood() {
  const defaultNumber = state.role === "donor" ? (state.donor.number || "") : "";
  const defaultLocation = state.role === "donor" ? (state.donor.location || "") : "";
  main.innerHTML = `
    <div class="donate-food">
      <h2>Donate Food</h2>
      <input id="foodPhoto" type="file" accept="image/*" />
      <input id="foodName" placeholder="Food Name" />
      <input id="expiry" type="datetime-local" />
      <input id="contactNumber" placeholder="Number" value="${defaultNumber}" />
      <input id="pickupLocation" placeholder="Location" value="${defaultLocation}" />
      <div>
        <button id="btnUseCurrent">Use Current Location (AI)</button>
        <button id="btnSearchLoc">Search Location (AI)</button>
      </div>
      <button id="uploadFoodBtn">Upload Food</button>
    </div>
  `;
  document.getElementById("btnUseCurrent").onclick = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(pos => {
        const s = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
        document.getElementById("pickupLocation").value = s;
      });
    }
  };
  document.getElementById("btnSearchLoc").onclick = () => openMapsSearch("Pickup location");
  document.getElementById("uploadFoodBtn").onclick = () => {
    const foodNameEl = document.getElementById("foodName");
    const expiryEl = document.getElementById("expiry");
    const numberEl = document.getElementById("contactNumber");
    const locationEl = document.getElementById("pickupLocation");

    const foodName = foodNameEl.value.trim();
    const expiry = expiryEl.value;
    const number = numberEl.value.trim();
    const location = locationEl.value.trim();
    const photoInput = document.getElementById("foodPhoto");
    const photoName = photoInput.files[0] ? photoInput.files[0].name : "";

    // Reset error styles
    [foodNameEl, expiryEl, numberEl, locationEl].forEach(el => el.classList.remove('error'));

    // Basic validation
    let hasError = false;
    if (!foodName) { foodNameEl.classList.add('error'); hasError = true; }
    if (!expiry) { expiryEl.classList.add('error'); hasError = true; }
    if (!number || number.replace(/\D/g, '').length < 8) { numberEl.classList.add('error'); hasError = true; }
    if (!location) { locationEl.classList.add('error'); hasError = true; }
    if (expiry) {
      const exp = new Date(expiry);
      if (isNaN(exp.getTime()) || exp <= new Date()) { expiryEl.classList.add('error'); hasError = true; }
    }
    if (hasError) { showToast('Please complete all required fields (valid future expiry and phone).'); return; }
    const donation = {
      id: uid("don"),
      foodName, expiry, number, location, photoName,
      by: state.role === "donor" ? { role: "donor", email: state.donor.email } : { role: "guest", email: null },
      status: "posted",
      claimedBy: null,
    };
    state.donations.unshift(donation);
    state.notifications.unshift("AI: Nearby NGOs notified about your donation!");
    persist();
    // Open maps to show nearby NGOs for the demo
    openMapsSearch("NGO near me");
    renderDonorMap(donation.id);
  };
}

function renderDonorMap(latestDonationId) {
  const latest = state.donations.find(d => d.id === latestDonationId) || state.donations[0];
  main.innerHTML = `
    <div class="map-section">
      <h2>Nearby NGOs (AI)</h2>
      <div class="map-placeholder">[Google Maps nearby NGOs]</div>
      <ul id="ngoList"></ul>
      <h3>Your Uploaded Donations</h3>
      <ul>${state.donations.map(d => `<li>${d.foodName} - ${d.expiry} ${d.claimedBy ? '<span class="claimed">(claimed)</span>' : ''}</li>`).join("")}</ul>
    </div>
  `;
  const ngoList = document.getElementById("ngoList");
  state.ngos.forEach(ngo => {
    const claimed = latest && latest.claimedBy && latest.claimedBy !== ngo.id;
    const isClaimer = latest && latest.claimedBy === ngo.id;
    const li = document.createElement("li");
    li.innerHTML = `${ngo.name} - ${ngo.location} ${
      claimed ? `<span class="claimed">Already Claimed</span>` : isClaimer ? `<span>Accepted</span>` : `<button data-accept>Accept (simulate)</button>`
    }`;
    const btn = li.querySelector("[data-accept]");
    if (btn) {
      btn.onclick = () => {
        // Simulate NGO acceptance from donor view (for demo)
        latest.claimedBy = ngo.id;
        latest.status = "accepted";
        state.notifications.unshift(`AI: ${ngo.name} accepted your donation!`);
        persist();
        renderDonorTrack(latest);
      };
    }
    ngoList.appendChild(li);
  });
}

function renderDonorTrack(donation) {
  const d = donation || state.donations[0];
  const ngo = d ? state.ngos.find(n => n.id === d.claimedBy) : null;
  main.innerHTML = `
    <div class="map-section">
      <h2>Live Tracking (AI)</h2>
      <div class="map-placeholder">[Live Map: NGO route]</div>
      <p>${ngo ? `NGO ${ngo.name} is on the way to collect your donation!` : "Waiting for NGO to accept..."}</p>
      ${d && ngo ? `<button id="openRoute">Open Route</button>` : ''}
    </div>
  `;
  if (d && ngo) {
    document.getElementById("openRoute").onclick = () => {
      openMapsDirections(ngo.location, d.location);
    };
  }
}

function renderDonorHistory() {
  const totals = {
    count: state.donations.length,
  };
  main.innerHTML = `
    <div class="dashboard">
      <h2>Donation History</h2>
      ${totals.count === 0 ? "<p>No donations yet.</p>" : `<ul>${state.donations.map(d => `<li>${d.foodName} - ${d.expiry} - ${d.status}</li>`).join("")}</ul>`}
    </div>
  `;
}

function renderDonorStatus() {
  const d = state.donations[0];
  main.innerHTML = `
    <div class="dashboard">
      <h2>Donation Status</h2>
      ${d ? `
      <ul>
        <li>Donation Posted</li>
        <li>${d.claimedBy ? "NGO Accepted" : "Waiting for NGO..."}</li>
        <li>${d.status === 'received' || d.status === 'served' ? "NGO Received" : ""}</li>
        <li>${d.status === 'served' ? "Food Served" : ""}</li>
      </ul>
      <button id="trackLocationBtn">Track Location</button>
      ` : '<p>No current donation.</p>'}
    </div>
  `;
  if (d) document.getElementById("trackLocationBtn").onclick = () => renderDonorTrack(d);
}

function renderNotifications() {
  main.innerHTML = `
    <div class="notifications">
      <h2>Notifications</h2>
      <ul>${state.notifications.map(n => `<li>${n}</li>`).join("")}</ul>
    </div>
  `;
}

function renderDonorProfile() {
  main.innerHTML = `
    <div class="dashboard">
      <h2>Profile</h2>
      <p>Name: ${state.donor.name || ""}</p>
      <p>Email: ${state.donor.email || ""}</p>
      <p>Number: ${state.donor.number || ""}</p>
      <p>Location: ${state.donor.location || ""}</p>
      <button id="editDonorProfileBtn">Edit Profile</button>
    </div>
  `;
  document.getElementById("editDonorProfileBtn").onclick = () => {
    main.innerHTML = `
      <div class="dashboard">
        <h2>Edit Profile</h2>
        <input id="editName" value="${state.donor.name || ""}" />
        <input id="editEmail" value="${state.donor.email || ""}" />
        <input id="editNumber" value="${state.donor.number || ""}" />
        <input id="editLocation" value="${state.donor.location || ""}" />
        <button id="saveDonorProfileBtn">Save</button>
      </div>
    `;
    document.getElementById("saveDonorProfileBtn").onclick = () => {
      state.donor.name = document.getElementById("editName").value;
      state.donor.email = document.getElementById("editEmail").value;
      state.donor.number = document.getElementById("editNumber").value;
      state.donor.location = document.getElementById("editLocation").value;
      saveUser("donor", { ...state.donor, password: (state.users.donors.find(u => u.email === state.donor.email) || {}).password || "" });
      persist();
      renderDonorProfile();
    };
  };
}

// NGO views
function renderNGODashboard() {
  main.innerHTML = `
    <div class="dashboard">
      <h2>Welcome, ${state.ngo.name || "NGO"}!</h2>
      <button id="viewDonationsBtn">View Available Donations</button>
      <h3>Donation History</h3>
      <p>No donations yet.</p>
    </div>
  `;
  document.getElementById("viewDonationsBtn").onclick = renderNGOAvailable;
}

function renderNGOAvailable() {
  const available = state.donations.filter(d => !d.claimedBy);
  main.innerHTML = `
    <div class="dashboard">
      <h2>Available Donations</h2>
      ${available.length === 0 ? `<div><p>No donations available.</p><button id="requestFoodBtn">Request Food</button></div>` : `<ul id="ngoDonationList"></ul>`}
    </div>
  `;
  if (available.length === 0) {
    const btn = document.getElementById("requestFoodBtn");
    if (btn) btn.onclick = () => {
      state.notifications.unshift("AI: NGO requested food from nearby donors.");
      persist();
      renderNotifications();
    };
  } else {
    const ngoDonationList = document.getElementById("ngoDonationList");
    available.forEach(d => {
      const li = document.createElement("li");
      li.innerHTML = `${d.foodName} - ${d.expiry} - ${d.location} <button data-acc>Accept</button> <button data-dec>Decline</button>`;
      li.querySelector("[data-acc]").onclick = () => {
        d.claimedBy = state.ngos[0]?.id || "ngo-demo"; // simulate current NGO for demo
        d.status = "accepted";
        state.notifications.unshift("AI: Your donation was accepted by an NGO!");
        persist();
        openMapsDirections(state.ngo.location || "NGO location", d.location || "Donor location");
        renderNGOTrack(d);
      };
      li.querySelector("[data-dec]").onclick = () => {
        state.notifications.unshift("AI: You declined a donation.");
        persist();
        renderNGOAvailable();
      };
      ngoDonationList.appendChild(li);
    });
  }
}

function renderNGOTrack(donation) {
  main.innerHTML = `
    <div class="map-section">
      <h2>Live Map: Route to Donor</h2>
      <div class="map-placeholder">[Live Map: Route]</div>
      <p>Donor notified: NGO is on the way!</p>
      <button id="openRoute">Open Route</button>
    </div>
  `;
  document.getElementById("openRoute").onclick = () => openMapsDirections(state.ngo.location || "NGO location", donation.location || "Donor location");
}

function renderNGOHistory() {
  main.innerHTML = `
    <div class="dashboard">
      <h2>Donation History</h2>
      <p>No donations yet.</p>
    </div>
  `;
}

function renderNGOProfile() {
  main.innerHTML = `
    <div class="dashboard">
      <h2>Profile</h2>
      <p>Organisation: ${state.ngo.org || ""}</p>
      <p>Name: ${state.ngo.name || ""}</p>
      <p>Email: ${state.ngo.email || ""}</p>
      <p>Number: ${state.ngo.number || ""}</p>
      <p>Location: ${state.ngo.location || ""}</p>
      <button id="editNGOProfileBtn">Edit Profile</button>
    </div>
  `;
  document.getElementById("editNGOProfileBtn").onclick = () => {
    main.innerHTML = `
      <div class="dashboard">
        <h2>Edit Profile</h2>
        <input id="editOrg" value="${state.ngo.org || ""}" />
        <input id="editName" value="${state.ngo.name || ""}" />
        <input id="editEmail" value="${state.ngo.email || ""}" />
        <input id="editNumber" value="${state.ngo.number || ""}" />
        <input id="editLocation" value="${state.ngo.location || ""}" />
        <button id="saveNGOProfileBtn">Save</button>
      </div>
    `;
    document.getElementById("saveNGOProfileBtn").onclick = () => {
      state.ngo.org = document.getElementById("editOrg").value;
      state.ngo.name = document.getElementById("editName").value;
      state.ngo.email = document.getElementById("editEmail").value;
      state.ngo.number = document.getElementById("editNumber").value;
      state.ngo.location = document.getElementById("editLocation").value;
      saveUser("ngo", { ...state.ngo, password: (state.users.ngos.find(u => u.email === state.ngo.email) || {}).password || "" });
      persist();
      renderNGOProfile();
    };
  };
}

// Guest
function renderGuestDashboard() {
  main.innerHTML = `
    <div class="dashboard">
      <h2>Welcome, Guest!</h2>
      <button id="guestDonateBtn">Donate Food</button>
    </div>
  `;
  document.getElementById("guestDonateBtn").onclick = renderDonateFood;
}

// Theme handling
const rootHtml = document.documentElement;
function applyTheme(theme) {
  if (theme === 'dark') { rootHtml.classList.add('dark'); document.body.classList.add('dark'); }
  else { rootHtml.classList.remove('dark'); document.body.classList.remove('dark'); }
}
const savedTheme = storage.load('fb_theme', 'light');
applyTheme(savedTheme);

window.addEventListener('DOMContentLoaded', () => {
  const toggleBtn = document.getElementById('themeToggle');
  if (toggleBtn) {
    toggleBtn.onclick = () => {
      const next = (rootHtml.classList.contains('dark') ? 'light' : 'dark');
      applyTheme(next);
      storage.save('fb_theme', next);
      toggleBtn.textContent = next === 'dark' ? '☀' : '🌙';
    };
    toggleBtn.textContent = savedTheme === 'dark' ? '☀' : '🌙';
  }
});

// Initial render
if (state.screen === "onboard") renderOnboard();
else renderLogin();
