'use strict';

const AUTHORIZED_ADMIN_EMAIL = "sb7479906@gmail.com";
const INITIAL_PIN = "2000";

const defaultSiteData = {
    phoneDisplay: "0300 8403161",
    waNumber: "923008403161",
    email: "info@links2000.com.pk",
    address: "141-A LDA AVENUE 1 LAHORE",
    labStatus: "Lab Operational • Lahore",
    heroMain: "Precision you can measure.",
    heroAccent: "Results you can trust.",
    heroDesc: "Accurate, traceable calibration of your measuring instruments, with certificates ready for any audit.",
    about1: "Based at 141-A LDA Avenue 1, Lahore, Links2000 Calibration & Testing Laboratory provides high-accuracy industrial calibration and Pressure Safety Valve (PSV) testing services aligned with ISO/IEC 17025 requirements.",
    about2: "Every calibration is performed against reference standards traceable to national and international SI units, ensuring your pharmaceutical, food, chemical, textile, or engineering plant passes regulatory and ISO audits with zero non-conformities.",
    psvTitle: "PSV testing — pressure safety & relief valves",
    psvDesc: "Set-pressure testing, seat leakage check and test certificate (API 527 / ASME compliant)",
    services: [
        { title: "Pressure & vacuum", desc: "Gauges, transmitters, switches", scope: "Range: -1 bar to 700 bar (Hydraulic & Pneumatic)" },
        { title: "Temperature", desc: "Thermometers, RTDs, thermocouples", scope: "Range: -40°C to 1200°C (Dry Block & Liquid Bath)" },
        { title: "Electrical", desc: "Multimeters, clamp meters, testers", scope: "AC/DC Voltage, Current, Resistance & Insulation" },
        { title: "Dimensional", desc: "Calipers, micrometers, gauges", scope: "Vernier Calipers, Micrometers, Dial & Feeler Gauges" },
        { title: "Mass & weighing", desc: "Balances, scales, test weights", scope: "Analytical Balances, Platform Scales & F1/M1 Weights" },
        { title: "Torque & force", desc: "Torque wrenches, force gauges", scope: "Click/Digital Torque Wrenches & Force Gauges" }
    ],
    certificates: {
        "L2K-2026-1042": {
            client: "SAMI Pharmaceuticals (Pvt.) Ltd.",
            instrument: "Digital Pressure Gauge (0–10 bar)",
            calDate: "15 Oct 2026",
            dueDate: "14 Oct 2027",
            status: "VALID • ISO/IEC 17025 Traceable"
        },
        "L2K-2026-1089": {
            client: "Packages Limited, Lahore",
            instrument: "Pressure Safety Valve (PSV Set @ 8.5 bar)",
            calDate: "02 Nov 2026",
            dueDate: "01 Nov 2027",
            status: "VALID • Set-Pressure & Seat Leak Passed"
        }
    },
    quotes: []
};

let siteData = JSON.parse(localStorage.getItem('links2000_cms_data')) || JSON.parse(JSON.stringify(defaultSiteData));
let activePin = localStorage.getItem('links2000_custom_pin') || INITIAL_PIN;
let isAdminAuthenticated = sessionStorage.getItem('links2000_admin_session') === AUTHORIZED_ADMIN_EMAIL;
let db = null;
let auth = null;

// =========================================================================
// 1. MULTI-PAGE ROUTER (HOME PAGE FIRST + BACK RETURNS TO HOME)
// =========================================================================
function navigateTo(pageName, pushHistory = true) {
    document.querySelectorAll('.page-view').forEach(section => {
        section.classList.add('hidden');
    });
    document.getElementById('mobileMenu').classList.add('hidden');

    const target = document.getElementById('page-' + pageName) || document.getElementById('page-home');
    target.classList.remove('hidden');

    document.querySelectorAll('.nav-link').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.nav === pageName);
    });

    if (pageName === 'admin') checkAdminState();

    if (pushHistory) {
        const hash = pageName === 'home' ? '#home' : `#${pageName}`;
        history.pushState({ page: pageName }, '', hash);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

window.addEventListener('popstate', (event) => {
    const page = (event.state && event.state.page) ? event.state.page : 'home';
    navigateTo(page, false);
});

function toggleMobileMenu() {
    document.getElementById('mobileMenu').classList.toggle('hidden');
}

// =========================================================================
// 2. FIREBASE CLOUD SYNC (OPTIONAL)
// =========================================================================
function initFirebase() {
    const savedCfg = localStorage.getItem('links2000_firebase_cfg');
    if (!savedCfg || typeof firebase === 'undefined') return;

    try {
        const firebaseConfig = JSON.parse(savedCfg);
        if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
        db = firebase.firestore();
        auth = firebase.auth();

        document.getElementById('cloudStatusBadge').textContent = "🟢 Firebase Cloud Live";

        db.collection('links2000').doc('siteConfig').onSnapshot((doc) => {
            if (doc.exists) {
                const cloudData = doc.data();
                if (cloudData.syncedPin) {
                    activePin = cloudData.syncedPin;
                    localStorage.setItem('links2000_custom_pin', activePin);
                }
                siteData = { ...siteData, ...cloudData };
                localStorage.setItem('links2000_cms_data', JSON.stringify(siteData));
                renderEntireWebsite();
                if (isAdminAuthenticated) populateAdminFields();
            }
        });

        auth.onAuthStateChanged((user) => {
            if (user && user.email && user.email.toLowerCase() === AUTHORIZED_ADMIN_EMAIL) {
                isAdminAuthenticated = true;
                sessionStorage.setItem('links2000_admin_session', AUTHORIZED_ADMIN_EMAIL);
                checkAdminState();
            }
        });
    } catch (err) {
        console.error("Firebase Init Error:", err);
    }
}

function saveFirebaseConfig() {
    if (!isAdminAuthenticated) return;
    const raw = document.getElementById('firebaseConfigInput').value.trim();
    try {
        JSON.parse(raw);
        localStorage.setItem('links2000_firebase_cfg', raw);
        initFirebase();
        persistData();
        alert("Firebase connected and synced.");
    } catch (e) {
        alert("Invalid JSON format.");
    }
}

async function persistData() {
    localStorage.setItem('links2000_cms_data', JSON.stringify(siteData));
    renderEntireWebsite();
    if (db) {
        try {
            await db.collection('links2000').doc('siteConfig').set({
                ...siteData,
                syncedPin: activePin
            }, { merge: true });
        } catch (e) {
            console.warn("Firestore sync note:", e.message);
        }
    }
}

// =========================================================================
// 3. ADMIN AUTHENTICATION & PIN MANAGEMENT
// =========================================================================
function signInWithGoogleFirebase() {
    const errBox = document.getElementById('adminLoginError');
    if (!auth) {
        errBox.textContent = "Google sign-in requires Firebase Cloud configuration.";
        errBox.classList.remove('hidden');
        return;
    }
    const provider = new firebase.auth.GoogleAuthProvider();
    auth.signInWithPopup(provider).then((result) => {
        const email = result.user.email.toLowerCase();
        if (email !== AUTHORIZED_ADMIN_EMAIL) {
            auth.signOut();
            errBox.textContent = "Access denied for this account.";
            errBox.classList.remove('hidden');
        } else {
            errBox.classList.add('hidden');
            isAdminAuthenticated = true;
            sessionStorage.setItem('links2000_admin_session', AUTHORIZED_ADMIN_EMAIL);
            checkAdminState();
        }
    }).catch((error) => {
        errBox.textContent = error.message;
        errBox.classList.remove('hidden');
    });
}

function authenticateLocalFallback(e) {
    e.preventDefault();
    const email = document.getElementById('adminEmailInput').value.trim().toLowerCase();
    const pin = document.getElementById('adminPinInput').value.trim();
    const errBox = document.getElementById('adminLoginError');

    if (email !== AUTHORIZED_ADMIN_EMAIL || pin !== activePin) {
        errBox.textContent = "Invalid email or security PIN.";
        errBox.classList.remove('hidden');
        return;
    }
    errBox.classList.add('hidden');
    document.getElementById('adminEmailInput').value = '';
    document.getElementById('adminPinInput').value = '';
    isAdminAuthenticated = true;
    sessionStorage.setItem('links2000_admin_session', AUTHORIZED_ADMIN_EMAIL);
    checkAdminState();
}

function changeAdminPin() {
    if (!isAdminAuthenticated) return;
    const curPin = document.getElementById('currentPinInput').value.trim();
    const nextPin = document.getElementById('newPinInput').value.trim();
    const confPin = document.getElementById('confirmPinInput').value.trim();
    const fb = document.getElementById('pinChangeFeedback');
    fb.classList.remove('hidden');

    if (curPin !== activePin) {
        fb.className = "alert-error";
        fb.textContent = "Current PIN does not match.";
        return;
    }
    if (nextPin.length < 4) {
        fb.className = "alert-error";
        fb.textContent = "New PIN must be at least 4 characters.";
        return;
    }
    if (nextPin !== confPin) {
        fb.className = "alert-error";
        fb.textContent = "New PIN and Confirm PIN do not match.";
        return;
    }

    activePin = nextPin;
    localStorage.setItem('links2000_custom_pin', activePin);
    persistData();

    document.getElementById('currentPinInput').value = '';
    document.getElementById('newPinInput').value = '';
    document.getElementById('confirmPinInput').value = '';

    fb.className = "toast-success";
    fb.textContent = "Security PIN updated successfully.";
}

function checkAdminState() {
    if (isAdminAuthenticated) {
        document.getElementById('adminLoginBox').classList.add('hidden');
        document.getElementById('adminDashboardBox').classList.remove('hidden');
        document.getElementById('navAdminLabel').textContent = "Admin (Active)";
        populateAdminFields();
    } else {
        document.getElementById('adminLoginBox').classList.remove('hidden');
        document.getElementById('adminDashboardBox').classList.add('hidden');
        document.getElementById('navAdminLabel').textContent = "Admin";
    }
}

function logoutAdmin() {
    isAdminAuthenticated = false;
    sessionStorage.removeItem('links2000_admin_session');
    if (auth) auth.signOut();
    checkAdminState();
    navigateTo('home');
}

// =========================================================================
// 4. RENDERING & PUBLIC INTERACTIONS
// =========================================================================
function renderEntireWebsite() {
    document.getElementById('topEmailText').textContent = siteData.email;
    document.getElementById('topEmailLink').href = `mailto:${siteData.email}`;
    document.getElementById('topAddressText').textContent = siteData.address;
    document.getElementById('footerCopyText').textContent = `© 2026 Links2000 Calibration & Testing Laboratory • ${siteData.address}`;
    document.getElementById('cardCallNum').textContent = siteData.phoneDisplay;
    document.getElementById('cardCallBtn').href = `tel:+${siteData.waNumber}`;
    document.getElementById('floatingWaBtn').href = `https://wa.me/${siteData.waNumber}`;

    document.getElementById('contactPageAddress').textContent = siteData.address;
    document.getElementById('contactPagePhone').textContent = siteData.phoneDisplay;
    document.getElementById('contactPageEmail').textContent = siteData.email;

    document.getElementById('labStatusText').textContent = siteData.labStatus;
    document.getElementById('heroHeadingMain').textContent = siteData.heroMain;
    document.getElementById('heroHeadingAccent').textContent = siteData.heroAccent;
    document.getElementById('heroDescription').textContent = siteData.heroDesc;
    document.getElementById('aboutPara1').textContent = siteData.about1;
    document.getElementById('aboutPara2').textContent = siteData.about2;

    document.getElementById('psvServiceTitle').textContent = siteData.psvTitle;
    document.getElementById('psvServiceDesc').textContent = siteData.psvDesc;
    document.getElementById('statDisciplineCount').textContent = (siteData.services.length + 1) + "+";

    const grid = document.getElementById('servicesGrid');
    const select = document.getElementById('qService');
    grid.innerHTML = '';
    select.innerHTML = `<option value="${siteData.psvTitle}">${siteData.psvTitle}</option>`;

    siteData.services.forEach(s => {
        grid.innerHTML += `
            <article onclick="selectServiceForQuote('${s.title.replace(/'/g, "\\'")}')" class="service-card">
                <div>
                    <div class="service-icon">
                        <svg class="icon-md" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                    </div>
                    <h3>${s.title}</h3>
                    <p>${s.desc}</p>
                </div>
                <div class="service-footer">
                    <span class="service-scope">${s.scope}</span>
                    <span class="service-cta">Quote →</span>
                </div>
            </article>
        `;
        select.innerHTML += `<option value="${s.title}">${s.title}</option>`;
    });
    select.innerHTML += `<option value="Multiple Instruments / Plant Audit">Multiple Instruments / Plant Audit</option>`;
}

function selectServiceForQuote(serviceTitle) {
    navigateTo('quote');
    document.getElementById('qService').value = serviceTitle;
}

function handleQuoteSubmit(mode) {
    const name = document.getElementById('qName').value.trim();
    const company = document.getElementById('qCompany').value.trim();
    const phone = document.getElementById('qPhone').value.trim();
    const service = document.getElementById('qService').value;
    const location = document.getElementById('qLocation').value;
    const qty = document.getElementById('qQty').value.trim() || 'Not specified';
    const notes = document.getElementById('qNotes').value.trim() || 'None';

    if (!name || !company || !phone) {
        alert('Please fill Name, Company, and Phone number first.');
        return;
    }

    const newQuote = {
        id: 'Q-' + Date.now().toString().slice(-5),
        date: new Date().toLocaleString(),
        name, company, phone, service, location, qty, notes,
        status: 'Pending'
    };
    siteData.quotes.unshift(newQuote);
    persistData();

    const toast = document.getElementById('quoteToast');
    toast.textContent = `✓ Quote Request (${newQuote.id}) submitted.`;
    toast.classList.remove('hidden');

    if (mode === 'whatsapp') {
        const msg = `*NEW CALIBRATION QUOTE - LINKS2000*\n*Ref:* ${newQuote.id}\n*Name:* ${name}\n*Company:* ${company}\n*Phone:* ${phone}\n*Service:* ${service}\n*Mode:* ${location}\n*Qty:* ${qty}\n*Notes:* ${notes}`;
        window.open(`https://wa.me/${siteData.waNumber}?text=${encodeURIComponent(msg)}`, '_blank');
    } else if (mode === 'email') {
        window.location.href = `mailto:${siteData.email}?subject=${encodeURIComponent('Quote Request [' + newQuote.id + '] - ' + company)}&body=${encodeURIComponent('Name: ' + name + '\nCompany: ' + company + '\nPhone: ' + phone + '\nService: ' + service + '\nQty: ' + qty)}`;
    }
}

function verifyCertificate() {
    const id = document.getElementById('certInput').value.trim().toUpperCase();
    const res = document.getElementById('certResult');
    res.classList.remove('hidden');

    if (siteData.certificates[id]) {
        const c = siteData.certificates[id];
        res.className = "cert-result cert-valid";
        res.innerHTML = `<p><strong>✓ Verified Authentic Certificate (${id})</strong></p><p><strong>Client:</strong> ${c.client}</p><p><strong>Equipment:</strong> ${c.instrument}</p><p><strong>Cal Date:</strong> ${c.calDate} | <strong>Due Date:</strong> ${c.dueDate}</p><p><strong>Status:</strong> ${c.status}</p>`;
    } else {
        res.className = "cert-result cert-invalid";
        res.innerHTML = `<strong>Record Not Found:</strong> Please verify ID or contact Links2000 Lab at <strong>${siteData.phoneDisplay}</strong>.`;
    }
}

// =========================================================================
// 5. ADMIN CRUD OPERATIONS
// =========================================================================
function switchAdminTab(tabId) {
    document.querySelectorAll('.admin-panel-section').forEach(el => el.classList.add('hidden'));
    document.getElementById(tabId).classList.remove('hidden');
    document.querySelectorAll('.admin-tab').forEach(btn => btn.classList.remove('active'));
    document.getElementById('btn-' + tabId).classList.add('active');
}

function populateAdminFields() {
    document.getElementById('admPhoneDisplay').value = siteData.phoneDisplay;
    document.getElementById('admWaNumber').value = siteData.waNumber;
    document.getElementById('admEmail').value = siteData.email;
    document.getElementById('admLabStatus').value = siteData.labStatus;
    document.getElementById('admAddress').value = siteData.address;
    document.getElementById('admHeroMain').value = siteData.heroMain;
    document.getElementById('admHeroAccent').value = siteData.heroAccent;
    document.getElementById('admHeroDesc').value = siteData.heroDesc;
    document.getElementById('admAbout1').value = siteData.about1;
    document.getElementById('admAbout2').value = siteData.about2;
    document.getElementById('admPsvTitle').value = siteData.psvTitle;
    document.getElementById('admPsvDesc').value = siteData.psvDesc;
    document.getElementById('firebaseConfigInput').value = localStorage.getItem('links2000_firebase_cfg') || '';

    const srvList = document.getElementById('adminServicesList');
    srvList.innerHTML = '';
    siteData.services.forEach((s, idx) => {
        srvList.innerHTML += `<div class="admin-list-item"><div><strong>${s.title}</strong><p class="sub-note">${s.desc} • ${s.scope}</p></div><button type="button" onclick="deleteService(${idx})" class="btn btn-danger">Delete</button></div>`;
    });

    const certList = document.getElementById('adminCertList');
    certList.innerHTML = '';
    Object.keys(siteData.certificates).forEach(certId => {
        const c = siteData.certificates[certId];
        certList.innerHTML += `<div class="admin-list-item"><div><strong>${certId} — ${c.client}</strong><p class="sub-note">${c.instrument} (${c.calDate} → ${c.dueDate})</p></div><button type="button" onclick="deleteCertificate('${certId}')" class="btn btn-danger">Remove</button></div>`;
    });

    document.getElementById('quoteCountBadge').textContent = siteData.quotes.length;
    const qList = document.getElementById('adminQuotesList');
    qList.innerHTML = siteData.quotes.length === 0 ? `<p class="sub-note">No inquiries yet.</p>` : '';
    siteData.quotes.forEach((q, idx) => {
        const isDone = q.status === 'Completed';
        qList.innerHTML += `<div class="quote-item"><div class="flex-between"><strong>${q.id} • ${q.company} (${q.name})</strong><span class="${isDone ? 'badge-done' : 'badge-pending'}">${q.status || 'Pending'}</span></div><p><strong>Service:</strong> ${q.service} | <strong>Mode:</strong> ${q.location} | <strong>Qty:</strong> ${q.qty} | <strong>Phone:</strong> ${q.phone}</p><div class="btn-row"><a href="https://wa.me/${q.phone.replace(/[^0-9]/g,'')}" target="_blank" class="btn btn-whatsapp">Reply WhatsApp</a><button type="button" onclick="toggleQuoteStatus(${idx})" class="btn btn-navy">Mark ${isDone ? 'Pending' : 'Completed'}</button><button type="button" onclick="deleteQuote(${idx})" class="btn btn-danger">Delete</button></div></div>`;
    });
}

function saveGeneralSettings() {
    if (!isAdminAuthenticated) return;
    siteData.phoneDisplay = document.getElementById('admPhoneDisplay').value.trim();
    siteData.waNumber = document.getElementById('admWaNumber').value.trim();
    siteData.email = document.getElementById('admEmail').value.trim();
    siteData.labStatus = document.getElementById('admLabStatus').value.trim();
    siteData.address = document.getElementById('admAddress').value.trim();
    siteData.heroMain = document.getElementById('admHeroMain').value.trim();
    siteData.heroAccent = document.getElementById('admHeroAccent').value.trim();
    siteData.heroDesc = document.getElementById('admHeroDesc').value.trim();
    siteData.about1 = document.getElementById('admAbout1').value.trim();
    siteData.about2 = document.getElementById('admAbout2').value.trim();
    persistData();
    alert('Settings saved and updated.');
}

function savePsvSettings() {
    if (!isAdminAuthenticated) return;
    siteData.psvTitle = document.getElementById('admPsvTitle').value.trim();
    siteData.psvDesc = document.getElementById('admPsvDesc').value.trim();
    persistData();
    alert('PSV service updated.');
}

function addNewService() {
    if (!isAdminAuthenticated) return;
    const title = document.getElementById('newSrvTitle').value.trim();
    const desc = document.getElementById('newSrvDesc').value.trim();
    const scope = document.getElementById('newSrvScope').value.trim();
    if (!title || !desc) return alert('Title and description required.');
    siteData.services.push({ title, desc, scope: scope || 'ISO/IEC 17025 Traceable' });
    ['newSrvTitle','newSrvDesc','newSrvScope'].forEach(id => document.getElementById(id).value = '');
    persistData();
    populateAdminFields();
}

function deleteService(idx) {
    if (!isAdminAuthenticated) return;
    siteData.services.splice(idx, 1);
    persistData();
    populateAdminFields();
}

function addCertificate() {
    if (!isAdminAuthenticated) return;
    const id = document.getElementById('newCertId').value.trim().toUpperCase();
    const client = document.getElementById('newCertClient').value.trim();
    const instrument = document.getElementById('newCertInst').value.trim();
    const calDate = document.getElementById('newCertDate').value.trim();
    const dueDate = document.getElementById('newCertDue').value.trim();
    if (!id || !client || !instrument) return alert('Certificate ID, client, and instrument required.');
    siteData.certificates[id] = {
        client,
        instrument,
        calDate: calDate || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        dueDate: dueDate || '1 Year from Calibration',
        status: 'VALID • ISO/IEC 17025 Traceable'
    };
    ['newCertId','newCertClient','newCertInst','newCertDate','newCertDue'].forEach(el => document.getElementById(el).value = '');
    persistData();
    populateAdminFields();
}

function deleteCertificate(id) {
    if (!isAdminAuthenticated) return;
    delete siteData.certificates[id];
    persistData();
    populateAdminFields();
}

function toggleQuoteStatus(idx) {
    if (!isAdminAuthenticated) return;
    siteData.quotes[idx].status = siteData.quotes[idx].status === 'Completed' ? 'Pending' : 'Completed';
    persistData();
    populateAdminFields();
}

function deleteQuote(idx) {
    if (!isAdminAuthenticated) return;
    siteData.quotes.splice(idx, 1);
    persistData();
    populateAdminFields();
}

function clearAllQuotes() {
    if (!isAdminAuthenticated) return;
    if (confirm('Clear all quote inquiries?')) {
        siteData.quotes = [];
        persistData();
        populateAdminFields();
    }
}

function factoryResetSite() {
    if (!isAdminAuthenticated) return;
    if (confirm('Reset all data to factory defaults?')) {
        siteData = JSON.parse(JSON.stringify(defaultSiteData));
        activePin = INITIAL_PIN;
        localStorage.setItem('links2000_custom_pin', activePin);
        persistData();
        populateAdminFields();
    }
}

// Initialize Website
renderEntireWebsite();
initFirebase();
history.replaceState({ page: 'home' }, '', '#home');
navigateTo('home', false);