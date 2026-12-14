import React, { useState, useEffect } from 'react';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, onSnapshot, setDoc } from 'firebase/firestore';

const AUTHORIZED_ADMIN_EMAIL = 'sb7479906@gmail.com';
const INITIAL_PIN = '2000';

const defaultSiteData = {
  phoneDisplay: '0300 8403161',
  waNumber: '923008403161',
  email: 'info@links2000.com.pk',
  address: '141-A LDA AVENUE 1 LAHORE',
  labStatus: 'Lab Operational • Lahore',
  heroMain: 'Precision you can measure.',
  heroAccent: 'Results you can trust.',
  heroDesc: 'Accurate, traceable calibration of your measuring instruments, with certificates ready for any audit.',
  about1: 'Based at 141-A LDA Avenue 1, Lahore, Links2000 Calibration & Testing Laboratory provides high-accuracy industrial calibration and Pressure Safety Valve (PSV) testing services aligned with ISO/IEC 17025 requirements.',
  about2: 'Every calibration is performed against reference standards traceable to national and international SI units, ensuring your pharmaceutical, food, chemical, textile, or engineering plant passes regulatory and ISO audits with zero non-conformities.',
  psvTitle: 'PSV testing — pressure safety & relief valves',
  psvDesc: 'Set-pressure testing, seat leakage check and test certificate (API 527 / ASME compliant)',
  services: [
    { title: 'Pressure & vacuum', desc: 'Gauges, transmitters, switches', scope: 'Range: -1 bar to 700 bar (Hydraulic & Pneumatic)' },
    { title: 'Temperature', desc: 'Thermometers, RTDs, thermocouples', scope: 'Range: -40°C to 1200°C (Dry Block & Liquid Bath)' },
    { title: 'Electrical', desc: 'Multimeters, clamp meters, testers', scope: 'AC/DC Voltage, Current, Resistance & Insulation' },
    { title: 'Dimensional', desc: 'Calipers, micrometers, gauges', scope: 'Vernier Calipers, Micrometers, Dial & Feeler Gauges' },
    { title: 'Mass & weighing', desc: 'Balances, scales, test weights', scope: 'Analytical Balances, Platform Scales & F1/M1 Weights' },
    { title: 'Torque & force', desc: 'Torque wrenches, force gauges', scope: 'Click/Digital Torque Wrenches & Force Gauges' }
  ],
  certificates: {
    'L2K-2026-1042': {
      client: 'SAMI Pharmaceuticals (Pvt.) Ltd.',
      instrument: 'Digital Pressure Gauge (0–10 bar)',
      calDate: '15 Oct 2026',
      dueDate: '14 Oct 2027',
      status: 'VALID • ISO/IEC 17025 Traceable'
    },
    'L2K-2026-1089': {
      client: 'Packages Limited, Lahore',
      instrument: 'Pressure Safety Valve (PSV Set @ 8.5 bar)',
      calDate: '02 Nov 2026',
      dueDate: '01 Nov 2027',
      status: 'VALID • Set-Pressure & Seat Leak Passed'
    }
  },
  quotes: []
};

export default function App() {
  const [activePage, setActivePage] = useState('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [siteData, setSiteData] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('links2000_cms_data')) || defaultSiteData;
    } catch {
      return defaultSiteData;
    }
  });

  const [activePin, setActivePin] = useState(() => localStorage.getItem('links2000_custom_pin') || INITIAL_PIN);
  const [isAdmin, setIsAdmin] = useState(() => sessionStorage.getItem('links2000_admin_session') === AUTHORIZED_ADMIN_EMAIL);
  const [cloudConnected, setCloudConnected] = useState(false);
  const [fbHandles, setFbHandles] = useState({ db: null, auth: null });

  // Verify Certificate State
  const [certInput, setCertInput] = useState('');
  const [certResult, setCertResult] = useState(null);

  // Quote Form State
  const [quoteForm, setQuoteForm] = useState({
    name: '', company: '', phone: '', service: defaultSiteData.psvTitle, location: 'In-Lab', qty: '', notes: ''
  });
  const [quoteToast, setQuoteToast] = useState('');

  // Admin Login & Dashboard State
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [loginError, setLoginError] = useState('');
  const [adminTab, setAdminTab] = useState('general');

  // Admin Edit Drafts
  const [generalDraft, setGeneralDraft] = useState(siteData);
  const [newService, setNewService] = useState({ title: '', desc: '', scope: '' });
  const [newCert, setNewCert] = useState({ id: '', client: '', instrument: '', calDate: '', dueDate: '' });
  const [pinForm, setPinForm] = useState({ current: '', next: '', confirm: '' });
  const [pinFeedback, setPinFeedback] = useState({ type: '', text: '' });
  const [fbConfigText, setFbConfigText] = useState(() => localStorage.getItem('links2000_firebase_cfg') || '');

  useEffect(() => {
    setGeneralDraft(siteData);
  }, [siteData]);

  // Browser History Back-to-Home Management
  useEffect(() => {
    window.history.replaceState({ page: 'home' }, '', '#home');
    const onPopState = (e) => {
      const targetPage = e.state?.page || 'home';
      setActivePage(targetPage);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = (page) => {
    setActivePage(page);
    setMobileMenuOpen(false);
    window.history.pushState({ page }, '', `#${page}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Initialize Firebase Cloud Sync if Configured
  const connectFirebaseFromString = (rawJson) => {
    if (!rawJson) return;
    try {
      const cfg = JSON.parse(rawJson);
      const app = getApps().length ? getApps()[0] : initializeApp(cfg);
      const db = getFirestore(app);
      const auth = getAuth(app);
      setFbHandles({ db, auth });
      setCloudConnected(true);

      onSnapshot(doc(db, 'links2000', 'siteConfig'), (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data.syncedPin) {
            setActivePin(data.syncedPin);
            localStorage.setItem('links2000_custom_pin', data.syncedPin);
          }
          setSiteData((prev) => {
            const merged = { ...prev, ...data };
            localStorage.setItem('links2000_cms_data', JSON.stringify(merged));
            return merged;
          });
        }
      });

      onAuthStateChanged(auth, (user) => {
        if (user?.email?.toLowerCase() === AUTHORIZED_ADMIN_EMAIL) {
          setIsAdmin(true);
          sessionStorage.setItem('links2000_admin_session', AUTHORIZED_ADMIN_EMAIL);
        }
      });
    } catch (err) {
      console.error('Firebase setup error:', err);
    }
  };

  useEffect(() => {
    const saved = localStorage.getItem('links2000_firebase_cfg');
    if (saved) connectFirebaseFromString(saved);
  }, []);

  const persistSiteData = async (updatedData, customPinOverride = activePin) => {
    setSiteData(updatedData);
    localStorage.setItem('links2000_cms_data', JSON.stringify(updatedData));
    if (fbHandles.db) {
      try {
        await setDoc(doc(fbHandles.db, 'links2000', 'siteConfig'), {
          ...updatedData,
          syncedPin: customPinOverride
        }, { merge: true });
      } catch (e) {
        console.warn('Cloud sync warning:', e.message);
      }
    }
  };

  // Quote Submission
  const handleQuoteSubmit = (mode) => {
    const { name, company, phone, service, location, qty, notes } = quoteForm;
    if (!name.trim() || !company.trim() || !phone.trim()) {
      alert('Please fill Name, Company, and Phone number first.');
      return;
    }

    const newQuote = {
      id: 'Q-' + Date.now().toString().slice(-5),
      date: new Date().toLocaleString(),
      name: name.trim(),
      company: company.trim(),
      phone: phone.trim(),
      service,
      location,
      qty: qty.trim() || 'Not specified',
      notes: notes.trim() || 'None',
      status: 'Pending'
    };

    const updated = { ...siteData, quotes: [newQuote, ...siteData.quotes] };
    persistSiteData(updated);
    setQuoteToast(`✓ Quote Request (${newQuote.id}) submitted.`);

    if (mode === 'whatsapp') {
      const msg = `*NEW CALIBRATION QUOTE - LINKS2000*\n*Ref:* ${newQuote.id}\n*Name:* ${newQuote.name}\n*Company:* ${newQuote.company}\n*Phone:* ${newQuote.phone}\n*Service:* ${newQuote.service}\n*Mode:* ${newQuote.location}\n*Qty:* ${newQuote.qty}\n*Notes:* ${newQuote.notes}`;
      window.open(`https://wa.me/${siteData.waNumber}?text=${encodeURIComponent(msg)}`, '_blank');
    } else if (mode === 'email') {
      window.location.href = `mailto:${siteData.email}?subject=${encodeURIComponent(`Quote Request [${newQuote.id}] - ${newQuote.company}`)}&body=${encodeURIComponent(`Name: ${newQuote.name}\nCompany: ${newQuote.company}\nPhone: ${newQuote.phone}\nService: ${newQuote.service}\nQty: ${newQuote.qty}`)}`;
    }
  };

  // Certificate Check
  const handleVerifyCert = () => {
    const cleanId = certInput.trim().toUpperCase();
    if (!cleanId) return;
    const found = siteData.certificates[cleanId];
    setCertResult(found ? { valid: true, id: cleanId, ...found } : { valid: false, id: cleanId });
  };

  // Admin Login & PIN Handlers
  const handleGoogleLogin = async () => {
    if (!fbHandles.auth) {
      setLoginError('Google sign-in requires Firebase Cloud configuration.');
      return;
    }
    try {
      const provider = new GoogleAuthProvider();
      const res = await signInWithPopup(fbHandles.auth, provider);
      if (res.user.email.toLowerCase() !== AUTHORIZED_ADMIN_EMAIL) {
        await signOut(fbHandles.auth);
        setLoginError('Access denied for this account.');
      } else {
        setLoginError('');
        setIsAdmin(true);
        sessionStorage.setItem('links2000_admin_session', AUTHORIZED_ADMIN_EMAIL);
      }
    } catch (err) {
      setLoginError(err.message);
    }
  };

  const handleCredentialLogin = (e) => {
    e.preventDefault();
    if (loginEmail.trim().toLowerCase() !== AUTHORIZED_ADMIN_EMAIL || loginPin.trim() !== activePin) {
      setLoginError('Invalid email or security PIN.');
      return;
    }
    setLoginError('');
    setLoginEmail('');
    setLoginPin('');
    setIsAdmin(true);
    sessionStorage.setItem('links2000_admin_session', AUTHORIZED_ADMIN_EMAIL);
  };

  const handleChangePin = () => {
    if (pinForm.current !== activePin) {
      setPinFeedback({ type: 'error', text: 'Current PIN does not match.' });
      return;
    }
    if (pinForm.next.length < 4) {
      setPinFeedback({ type: 'error', text: 'New PIN must be at least 4 characters.' });
      return;
    }
    if (pinForm.next !== pinForm.confirm) {
      setPinFeedback({ type: 'error', text: 'New PIN and Confirm PIN do not match.' });
      return;
    }
    setActivePin(pinForm.next);
    localStorage.setItem('links2000_custom_pin', pinForm.next);
    persistSiteData(siteData, pinForm.next);
    setPinForm({ current: '', next: '', confirm: '' });
    setPinFeedback({ type: 'success', text: 'Security PIN updated successfully.' });
  };

  const handleLogout = async () => {
    setIsAdmin(false);
    sessionStorage.removeItem('links2000_admin_session');
    if (fbHandles.auth) await signOut(fbHandles.auth);
    navigateTo('home');
  };

  return (
    <div className="app-shell">
      {/* Top Info Bar */}
      <div className="topbar">
        <div className="container topbar-inner">
          <div className="topbar-contacts">
            <a href={`mailto:${siteData.email}`} className="topbar-item">
              <svg className="icon-sm icon-teal" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>
              <span>{siteData.email}</span>
            </a>
            <span className="topbar-item">
              <svg className="icon-sm icon-teal" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
              <span>{siteData.address}</span>
            </span>
          </div>
          <div className="topbar-actions">
            <span className="badge-iso">{cloudConnected ? '🟢 Firebase Cloud Live' : 'ISO/IEC 17025 Quality System'}</span>
            <span className="divider">|</span>
            <button type="button" onClick={() => navigateTo('admin')} className="btn-admin-link">
              <svg className="icon-sm" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
              <span>{isAdmin ? 'Admin (Active)' : 'Admin'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Header */}
      <header className="site-header">
        <div className="container header-inner">
          <button type="button" onClick={() => navigateTo('home')} className="brand-logo">
            <div className="logo-mark">
              <div className="logo-core" />
              <span className="logo-dot" />
            </div>
            <div>
              <span className="logo-title">Links<span>2000</span></span>
              <p className="logo-subtitle">Calibration & Testing Laboratory</p>
            </div>
          </button>

          <nav className="desktop-nav">
            {[
              ['home', 'Home'],
              ['about', 'About Us'],
              ['services', 'Calibration Services'],
              ['process', 'How It Works'],
              ['verify', 'Verify Certificate'],
              ['contact', 'Contact Us']
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => navigateTo(key)}
                className={`nav-link ${activePage === key ? 'active' : ''}`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="header-cta">
            <button type="button" onClick={() => navigateTo('quote')} className="btn btn-teal">Request a Quote</button>
            <button type="button" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label="Toggle Menu" className="mobile-menu-btn">
              <svg className="icon-md" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16"/></svg>
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="mobile-nav">
            <button type="button" onClick={() => navigateTo('home')}>Home</button>
            <button type="button" onClick={() => navigateTo('about')}>About Us</button>
            <button type="button" onClick={() => navigateTo('services')}>Calibration Services</button>
            <button type="button" onClick={() => navigateTo('process')}>How It Works</button>
            <button type="button" onClick={() => navigateTo('verify')}>Verify Certificate</button>
            <button type="button" onClick={() => navigateTo('quote')} className="mobile-highlight">Request a Quote</button>
            <button type="button" onClick={() => navigateTo('contact')}>Contact Us</button>
          </div>
        )}
      </header>

      {/* Main Viewport */}
      <main className="main-content">
        {/* 1. HOME */}
        {activePage === 'home' && (
          <section>
            <div className="hero-section">
              <svg className="hero-bg-ring" viewBox="0 0 400 400" fill="none">
                <circle cx="200" cy="200" r="180" stroke="currentColor" strokeWidth="2" strokeDasharray="12 8" />
                <circle cx="200" cy="200" r="130" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="200" cy="200" r="65" stroke="currentColor" strokeWidth="3" />
              </svg>
              <div className="container hero-grid">
                <div>
                  <div className="hero-pill">Calibration & PSV Testing Services • ISO/IEC 17025</div>
                  <h1 className="hero-title">
                    <span>{siteData.heroMain}</span>
                    <span className="text-teal-light">{siteData.heroAccent}</span>
                  </h1>
                  <p className="hero-desc">{siteData.heroDesc}</p>
                  <div className="hero-checks">
                    <div className="check-item"><span className="check-badge">✓</span> Traceable to SI units</div>
                    <div className="check-item"><span className="check-badge">✓</span> Uncertainty stated</div>
                    <div className="check-item"><span className="check-badge">✓</span> In-lab & on-site</div>
                  </div>
                  <div className="hero-buttons">
                    <button type="button" onClick={() => navigateTo('quote')} className="btn btn-teal btn-lg">Request a Quote</button>
                    <button type="button" onClick={() => navigateTo('services')} className="btn btn-outline-light btn-lg">Explore Services →</button>
                  </div>
                </div>

                <div className="hero-status-card">
                  <div className="status-card-header">
                    <div className="status-live-row">
                      <span className="pulse-dot" />
                      <span className="status-live-text">{siteData.labStatus}</span>
                    </div>
                    <h3>ISO/IEC 17025 Quality System</h3>
                  </div>
                  <ul className="status-list">
                    <li><span>✓</span> Audit-ready calibration certificates with full measurement uncertainty budgets.</li>
                    <li><span>✓</span> Dedicated PSV & Relief Valve testing bench for set-pressure & seat leakage.</li>
                    <li><span>✓</span> Mobile field calibration engineers available across Pakistan.</li>
                  </ul>
                  <div className="status-card-actions">
                    <button type="button" onClick={() => navigateTo('verify')} className="btn btn-teal-soft">Verify Certificate</button>
                    <a href={`tel:+${siteData.waNumber}`} className="btn btn-navy-dark">Call {siteData.phoneDisplay}</a>
                  </div>
                </div>
              </div>
            </div>

            <div className="container section-pad">
              <div className="grid-4">
                {[
                  ['01 • Scope', 'Calibration & PSV Services', 'View all metrology disciplines & pressure relief valve testing.', 'services'],
                  ['02 • Workflow', 'How It Works', 'Step-by-step guide from quote request to ISO certificate issuance.', 'process'],
                  ['03 • Authenticity', 'Verify Certificate', 'Instant online verification of Links2000 calibration reports.', 'verify'],
                  ['04 • Laboratory', 'About & Quality System', 'Learn about our SI traceability, reference standards & Lahore facility.', 'about']
                ].map(([tag, title, desc, route]) => (
                  <article key={route} onClick={() => navigateTo(route)} className="hub-card">
                    <span className="hub-tag">{tag}</span>
                    <h3>{title}</h3>
                    <p>{desc}</p>
                    <span className="hub-link">Open Page →</span>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 2. ABOUT */}
        {activePage === 'about' && (
          <section className="section-pad">
            <div className="container stack-lg">
              <div><button type="button" onClick={() => navigateTo('home')} className="btn-back">← Back to Home</button></div>
              <div className="card-panel grid-2-align">
                <div>
                  <span className="eyebrow">About Links2000</span>
                  <h2 className="section-heading">Metrology & Inspection Excellence in Pakistan</h2>
                  <p className="body-text">{siteData.about1}</p>
                  <p className="body-text">{siteData.about2}</p>
                </div>
                <div className="grid-2">
                  <div className="stat-box"><p className="stat-num text-teal">100%</p><p className="stat-label">SI Traceability</p><p className="stat-note">Unbroken chain of calibrations to international standards.</p></div>
                  <div className="stat-box"><p className="stat-num">24–48h</p><p className="stat-label">Fast Turnaround</p><p className="stat-note">Express lab testing & digital certificate issuance.</p></div>
                  <div className="stat-box"><p className="stat-num">{siteData.services.length + 1}+</p><p className="stat-label">Metrology Disciplines</p><p className="stat-note">PSV, Pressure, Temp, Electrical, Mass, Dimensional & Torque.</p></div>
                  <div className="stat-box"><p className="stat-num text-teal">On-Site</p><p className="stat-label">Mobile Field Team</p><p className="stat-note">Zero plant downtime with at-site calibration engineers.</p></div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 3. SERVICES */}
        {activePage === 'services' && (
          <section className="section-pad">
            <div className="container stack-lg">
              <div className="flex-between">
                <button type="button" onClick={() => navigateTo('home')} className="btn-back">← Back to Home</button>
                <span className="hint-pill">Click any service card to request a quote</span>
              </div>
              <div>
                <span className="eyebrow">Scope of Accreditation & Testing</span>
                <h2 className="section-heading">Our calibration services</h2>
              </div>

              <div onClick={() => { setQuoteForm({ ...quoteForm, service: siteData.psvTitle }); navigateTo('quote'); }} className="psv-featured-card">
                <div className="psv-left">
                  <div className="psv-icon-box">
                    <svg className="icon-lg icon-teal" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"/></svg>
                  </div>
                  <div>
                    <div className="psv-title-row">
                      <h3>{siteData.psvTitle}</h3>
                      <span className="badge-featured">Featured Service</span>
                    </div>
                    <p className="psv-desc">{siteData.psvDesc}</p>
                  </div>
                </div>
                <span className="btn btn-navy">Select & Get Quote →</span>
              </div>

              <div className="grid-3">
                {siteData.services.map((srv, idx) => (
                  <article key={idx} onClick={() => { setQuoteForm({ ...quoteForm, service: srv.title }); navigateTo('quote'); }} className="service-card">
                    <div>
                      <div className="service-icon">
                        <svg className="icon-md" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                      </div>
                      <h3>{srv.title}</h3>
                      <p>{srv.desc}</p>
                    </div>
                    <div className="service-footer">
                      <span className="service-scope">{srv.scope}</span>
                      <span className="service-cta">Quote →</span>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 4. PROCESS */}
        {activePage === 'process' && (
          <section className="section-pad">
            <div className="container stack-lg">
              <div><button type="button" onClick={() => navigateTo('home')} className="btn-back">← Back to Home</button></div>
              <div className="card-panel">
                <span className="eyebrow">Simple 4-Step Process</span>
                <h2 className="section-heading mb-lg">How it works</h2>
                <div className="grid-4">
                  {[
                    ['01', 'Request a quote', 'Submit your instrument list online or via WhatsApp for an instant quotation.'],
                    ['02', 'Send instruments or book a site visit', 'Deliver to our Lahore lab or schedule an on-site engineer visit.'],
                    ['03', 'Calibration against reference standards', 'Precision testing traceable to SI units with controlled environmental monitoring.'],
                    ['04', 'Certificate issued with results', 'Audit-ready certificate issued with measured values and uncertainty statement.']
                  ].map(([num, title, desc]) => (
                    <div key={num} className="step-card">
                      <span className="step-num">{num}</span>
                      <h3>{title}</h3>
                      <p>{desc}</p>
                    </div>
                  ))}
                </div>
                <div className="step-footer">
                  <button type="button" onClick={() => navigateTo('quote')} className="btn btn-teal">Start Step 01: Request a Quote →</button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 5. VERIFY */}
        {activePage === 'verify' && (
          <section className="section-pad">
            <div className="container-sm stack-lg">
              <div><button type="button" onClick={() => navigateTo('home')} className="btn-back">← Back to Home</button></div>
              <div className="card-panel">
                <span className="eyebrow">ISO/IEC 17025 Digital Registry</span>
                <h2 className="section-heading">Verify Calibration Certificate</h2>
                <p className="sub-note">Enter the Certificate ID printed on your Links2000 calibration certificate to check validity.</p>
                <div className="verify-bar">
                  <input type="text" value={certInput} onChange={(e) => setCertInput(e.target.value)} placeholder="Enter Certificate ID" className="form-input uppercase" />
                  <button type="button" onClick={handleVerifyCert} className="btn btn-teal">Verify</button>
                </div>
                {certResult && (
                  <div className={`cert-result ${certResult.valid ? 'cert-valid' : 'cert-invalid'}`}>
                    {certResult.valid ? (
                      <>
                        <p><strong>✓ Verified Authentic Certificate ({certResult.id})</strong></p>
                        <p><strong>Client:</strong> {certResult.client}</p>
                        <p><strong>Equipment:</strong> {certResult.instrument}</p>
                        <p><strong>Cal Date:</strong> {certResult.calDate} | <strong>Due Date:</strong> {certResult.dueDate}</p>
                        <p><strong>Status:</strong> {certResult.status}</p>
                      </>
                    ) : (
                      <p><strong>Record Not Found:</strong> Please verify ID or contact Links2000 Lab at <strong>{siteData.phoneDisplay}</strong>.</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 6. QUOTE */}
        {activePage === 'quote' && (
          <section className="section-pad">
            <div className="container-md stack-lg">
              <div><button type="button" onClick={() => navigateTo('home')} className="btn-back">← Back to Home</button></div>
              <div className="form-card">
                <div className="form-card-header">
                  <div>
                    <h2>Request Your Calibration Quote</h2>
                    <p>Inquiries save directly to our lab portal & dispatch via WhatsApp or Email.</p>
                  </div>
                  <span className="badge-live">Live Sync</span>
                </div>
                <div className="form-body">
                  <div className="grid-2">
                    <div className="form-group">
                      <label>Your Name *</label>
                      <input type="text" value={quoteForm.name} onChange={(e) => setQuoteForm({ ...quoteForm, name: e.target.value })} placeholder="Full Name" className="form-input" />
                    </div>
                    <div className="form-group">
                      <label>Company / Plant Name *</label>
                      <input type="text" value={quoteForm.company} onChange={(e) => setQuoteForm({ ...quoteForm, company: e.target.value })} placeholder="Company Name" className="form-input" />
                    </div>
                    <div className="form-group">
                      <label>Phone / WhatsApp *</label>
                      <input type="tel" value={quoteForm.phone} onChange={(e) => setQuoteForm({ ...quoteForm, phone: e.target.value })} placeholder="Contact Number" className="form-input" />
                    </div>
                    <div className="form-group">
                      <label>Service Category</label>
                      <select value={quoteForm.service} onChange={(e) => setQuoteForm({ ...quoteForm, service: e.target.value })} className="form-input">
                        <option value={siteData.psvTitle}>{siteData.psvTitle}</option>
                        {siteData.services.map((s, idx) => <option key={idx} value={s.title}>{s.title}</option>)}
                        <option value="Multiple Instruments / Plant Audit">Multiple Instruments / Plant Audit</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid-2">
                    <div className="form-group">
                      <label>Service Location</label>
                      <select value={quoteForm.location} onChange={(e) => setQuoteForm({ ...quoteForm, location: e.target.value })} className="form-input">
                        <option value="In-Lab">In-Lab (Lahore Facility)</option>
                        <option value="On-Site">On-Site Calibration at Customer Plant</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Estimated Quantity</label>
                      <input type="text" value={quoteForm.qty} onChange={(e) => setQuoteForm({ ...quoteForm, qty: e.target.value })} placeholder="Instrument Count / Types" className="form-input" />
                    </div>
                  </div>
                  <div className="form-group">
                    <label>Additional Specifications / Ranges</label>
                    <textarea rows="3" value={quoteForm.notes} onChange={(e) => setQuoteForm({ ...quoteForm, notes: e.target.value })} placeholder="Mention ranges, accuracy requirements, or audit schedule..." className="form-input" />
                  </div>
                  {quoteToast && <div className="toast-success">{quoteToast}</div>}
                  <div className="form-actions">
                    <button type="button" onClick={() => handleQuoteSubmit('whatsapp')} className="btn btn-whatsapp flex-1">Submit & Send via WhatsApp</button>
                    <button type="button" onClick={() => handleQuoteSubmit('email')} className="btn btn-navy flex-1">Submit & Send via Email</button>
                    <button type="button" onClick={() => handleQuoteSubmit('portal')} className="btn btn-teal">Save to Portal</button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 7. CONTACT */}
        {activePage === 'contact' && (
          <section className="section-pad">
            <div className="container-lg stack-lg">
              <div><button type="button" onClick={() => navigateTo('home')} className="btn-back">← Back to Home</button></div>
              <div className="card-panel stack-md">
                <div>
                  <span className="eyebrow">Get In Touch</span>
                  <h2 className="section-heading">Contact Links2000 Laboratory</h2>
                </div>
                <div className="grid-3">
                  <div className="stat-box"><p className="eyebrow">Laboratory Address</p><p className="contact-val">{siteData.address}</p></div>
                  <div className="stat-box"><p className="eyebrow">Phone & WhatsApp</p><p className="contact-val">{siteData.phoneDisplay}</p></div>
                  <div className="stat-box"><p className="eyebrow">Official Email</p><p className="contact-val">{siteData.email}</p></div>
                </div>
                <div className="map-frame">
                  <iframe title="Links2000 Location Map" loading="lazy" referrerPolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=LDA+Avenue+1+Lahore&output=embed" />
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 8. ADMIN */}
        {activePage === 'admin' && (
          <section className="section-pad">
            <div className="container-lg stack-lg">
              <div><button type="button" onClick={() => navigateTo('home')} className="btn-back">← Back to Home</button></div>

              {!isAdmin ? (
                <div className="login-card">
                  <div className="login-header">
                    <div className="login-icon">
                      <svg className="icon-md" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
                    </div>
                    <div>
                      <h2>Administrator Login</h2>
                      <p>Authorized personnel only</p>
                    </div>
                  </div>

                  <button type="button" onClick={handleGoogleLogin} className="btn-google">
                    <svg className="icon-md" viewBox="0 0 24 24"><path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"/><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.7-.2-2.5H12v4.8h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"/><path fill="#FBBC05" d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.5s.2-1.7.4-2.5L1.6 7C.6 9 0 11.2 0 13.5s.6 4.5 1.6 6.5l3.7-2.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 21.1 7.4 24 12 24z"/></svg>
                    Sign in with Google
                  </button>

                  <div className="auth-divider"><span>Or Credential Sign-In</span></div>

                  <form onSubmit={handleCredentialLogin} className="stack-sm">
                    <div className="form-group">
                      <label>Admin Email</label>
                      <input type="email" required value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} placeholder="Enter admin email" autoComplete="username" className="form-input" />
                    </div>
                    <div className="form-group">
                      <label>Security PIN</label>
                      <input type="password" required value={loginPin} onChange={(e) => setLoginPin(e.target.value)} placeholder="Enter security PIN" autoComplete="current-password" className="form-input" />
                    </div>
                    <button type="submit" className="btn btn-navy w-full">Unlock Dashboard</button>
                  </form>
                  {loginError && <p className="alert-error">{loginError}</p>}
                </div>
              ) : (
                <div className="dashboard-card">
                  <div className="dashboard-topbar">
                    <div className="dashboard-title">
                      <span className="badge-admin">ADMIN</span>
                      <div>
                        <h3>Links2000 Control Panel</h3>
                        <p>Session Active</p>
                      </div>
                    </div>
                    <button type="button" onClick={handleLogout} className="btn btn-danger">Sign Out & Lock</button>
                  </div>

                  <div className="admin-tabs-bar">
                    {[
                      ['general', '1. General & About'],
                      ['services', '2. Services & PSV'],
                      ['certificates', '3. Certificates'],
                      ['quotes', `4. Quote Inbox (${siteData.quotes.length})`],
                      ['security', '5. PIN & Cloud Settings']
                    ].map(([key, label]) => (
                      <button key={key} type="button" onClick={() => setAdminTab(key)} className={`admin-tab ${adminTab === key ? 'active' : ''}`}>
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="dashboard-body">
                    {adminTab === 'general' && (
                      <div className="stack-md">
                        <div className="grid-2">
                          <div className="form-group"><label>Phone Display</label><input type="text" value={generalDraft.phoneDisplay} onChange={(e) => setGeneralDraft({ ...generalDraft, phoneDisplay: e.target.value })} className="form-input" /></div>
                          <div className="form-group"><label>WhatsApp Number</label><input type="text" value={generalDraft.waNumber} onChange={(e) => setGeneralDraft({ ...generalDraft, waNumber: e.target.value })} className="form-input" /></div>
                          <div className="form-group"><label>Official Email</label><input type="email" value={generalDraft.email} onChange={(e) => setGeneralDraft({ ...generalDraft, email: e.target.value })} className="form-input" /></div>
                          <div className="form-group"><label>Lab Status Badge</label><input type="text" value={generalDraft.labStatus} onChange={(e) => setGeneralDraft({ ...generalDraft, labStatus: e.target.value })} className="form-input" /></div>
                          <div className="form-group col-span-2"><label>Lab Address</label><input type="text" value={generalDraft.address} onChange={(e) => setGeneralDraft({ ...generalDraft, address: e.target.value })} className="form-input" /></div>
                          <div className="form-group"><label>Hero Main Title</label><input type="text" value={generalDraft.heroMain} onChange={(e) => setGeneralDraft({ ...generalDraft, heroMain: e.target.value })} className="form-input" /></div>
                          <div className="form-group"><label>Hero Accent Title</label><input type="text" value={generalDraft.heroAccent} onChange={(e) => setGeneralDraft({ ...generalDraft, heroAccent: e.target.value })} className="form-input" /></div>
                          <div className="form-group col-span-2"><label>Hero Sub-Description</label><textarea rows="2" value={generalDraft.heroDesc} onChange={(e) => setGeneralDraft({ ...generalDraft, heroDesc: e.target.value })} className="form-input" /></div>
                          <div className="form-group col-span-2"><label>About Us Paragraph 1</label><textarea rows="2" value={generalDraft.about1} onChange={(e) => setGeneralDraft({ ...generalDraft, about1: e.target.value })} className="form-input" /></div>
                          <div className="form-group col-span-2"><label>About Us Paragraph 2</label><textarea rows="2" value={generalDraft.about2} onChange={(e) => setGeneralDraft({ ...generalDraft, about2: e.target.value })} className="form-input" /></div>
                        </div>
                        <div>
                          <button type="button" onClick={() => { persistSiteData(generalDraft); alert('Settings saved.'); }} className="btn btn-teal">Save & Sync All Settings</button>
                        </div>
                      </div>
                    )}

                    {adminTab === 'services' && (
                      <div className="stack-md">
                        <div className="sub-box-teal stack-sm">
                          <h4 className="sub-heading">Featured PSV Service</h4>
                          <div className="grid-2">
                            <input type="text" value={generalDraft.psvTitle} onChange={(e) => setGeneralDraft({ ...generalDraft, psvTitle: e.target.value })} className="form-input" />
                            <input type="text" value={generalDraft.psvDesc} onChange={(e) => setGeneralDraft({ ...generalDraft, psvDesc: e.target.value })} className="form-input" />
                          </div>
                          <div><button type="button" onClick={() => { persistSiteData(generalDraft); alert('PSV card updated.'); }} className="btn btn-navy">Update PSV Card</button></div>
                        </div>

                        <div className="sub-box stack-sm">
                          <h4 className="sub-heading">Add New Service Discipline</h4>
                          <div className="grid-3">
                            <input type="text" value={newService.title} onChange={(e) => setNewService({ ...newService, title: e.target.value })} placeholder="Service Title" className="form-input" />
                            <input type="text" value={newService.desc} onChange={(e) => setNewService({ ...newService, desc: e.target.value })} placeholder="Instruments" className="form-input" />
                            <input type="text" value={newService.scope} onChange={(e) => setNewService({ ...newService, scope: e.target.value })} placeholder="Range / Scope" className="form-input" />
                          </div>
                          <div>
                            <button type="button" onClick={() => {
                              if (!newService.title.trim() || !newService.desc.trim()) return alert('Title and description required.');
                              persistSiteData({ ...siteData, services: [...siteData.services, { ...newService, scope: newService.scope || 'ISO/IEC 17025 Traceable' }] });
                              setNewService({ title: '', desc: '', scope: '' });
                            }} className="btn btn-teal">+ Add Service</button>
                          </div>
                        </div>

                        <div className="stack-sm">
                          {siteData.services.map((s, idx) => (
                            <div key={idx} className="admin-list-item">
                              <div><strong>{s.title}</strong><p className="sub-note">{s.desc} • {s.scope}</p></div>
                              <button type="button" onClick={() => persistSiteData({ ...siteData, services: siteData.services.filter((_, i) => i !== idx) })} className="btn btn-danger">Delete</button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {adminTab === 'certificates' && (
                      <div className="stack-md">
                        <div className="sub-box stack-sm">
                          <h4 className="sub-heading">Add Verified Certificate</h4>
                          <div className="grid-5">
                            <input type="text" value={newCert.id} onChange={(e) => setNewCert({ ...newCert, id: e.target.value })} placeholder="Certificate ID" className="form-input uppercase" />
                            <input type="text" value={newCert.client} onChange={(e) => setNewCert({ ...newCert, client: e.target.value })} placeholder="Client Company" className="form-input" />
                            <input type="text" value={newCert.instrument} onChange={(e) => setNewCert({ ...newCert, instrument: e.target.value })} placeholder="Instrument" className="form-input" />
                            <input type="text" value={newCert.calDate} onChange={(e) => setNewCert({ ...newCert, calDate: e.target.value })} placeholder="Calibration Date" className="form-input" />
                            <input type="text" value={newCert.dueDate} onChange={(e) => setNewCert({ ...newCert, dueDate: e.target.value })} placeholder="Due Date" className="form-input" />
                          </div>
                          <div>
                            <button type="button" onClick={() => {
                              const cid = newCert.id.trim().toUpperCase();
                              if (!cid || !newCert.client.trim() || !newCert.instrument.trim()) return alert('Certificate ID, client, and instrument required.');
                              const updatedCerts = {
                                ...siteData.certificates,
                                [cid]: {
                                  client: newCert.client.trim(),
                                  instrument: newCert.instrument.trim(),
                                  calDate: newCert.calDate.trim() || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
                                  dueDate: newCert.dueDate.trim() || '1 Year from Calibration',
                                  status: 'VALID • ISO/IEC 17025 Traceable'
                                }
                              };
                              persistSiteData({ ...siteData, certificates: updatedCerts });
                              setNewCert({ id: '', client: '', instrument: '', calDate: '', dueDate: '' });
                            }} className="btn btn-teal">+ Publish Certificate</button>
                          </div>
                        </div>

                        <div className="stack-sm">
                          {Object.entries(siteData.certificates).map(([cid, c]) => (
                            <div key={cid} className="admin-list-item">
                              <div><strong>{cid} — {c.client}</strong><p className="sub-note">{c.instrument} ({c.calDate} → {c.dueDate})</p></div>
                              <button type="button" onClick={() => {
                                const copy = { ...siteData.certificates };
                                delete copy[cid];
                                persistSiteData({ ...siteData, certificates: copy });
                              }} className="btn btn-danger">Remove</button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {adminTab === 'quotes' && (
                      <div className="stack-sm">
                        <div className="flex-between">
                          <h4 className="sub-heading">Customer Quote Inquiries</h4>
                          {siteData.quotes.length > 0 && (
                            <button type="button" onClick={() => { if (window.confirm('Clear all inquiries?')) persistSiteData({ ...siteData, quotes: [] }); }} className="btn-text-danger">Clear All</button>
                          )}
                        </div>
                        {siteData.quotes.length === 0 ? <p className="sub-note">No inquiries yet.</p> : siteData.quotes.map((q, idx) => (
                          <div key={q.id} className="quote-item">
                            <div className="flex-between">
                              <strong>{q.id} • {q.company} ({q.name})</strong>
                              <span className={q.status === 'Completed' ? 'badge-done' : 'badge-pending'}>{q.status}</span>
                            </div>
                            <p><strong>Service:</strong> {q.service} | <strong>Mode:</strong> {q.location} | <strong>Qty:</strong> {q.qty} | <strong>Phone:</strong> {q.phone}</p>
                            <div className="btn-row">
                              <a href={`https://wa.me/${q.phone.replace(/[^0-9]/g, '')}`} target="_blank" rel="noreferrer" className="btn btn-whatsapp">Reply WhatsApp</a>
                              <button type="button" onClick={() => {
                                const nextQuotes = [...siteData.quotes];
                                nextQuotes[idx].status = nextQuotes[idx].status === 'Completed' ? 'Pending' : 'Completed';
                                persistSiteData({ ...siteData, quotes: nextQuotes });
                              }} className="btn btn-navy">Mark {q.status === 'Completed' ? 'Pending' : 'Completed'}</button>
                              <button type="button" onClick={() => persistSiteData({ ...siteData, quotes: siteData.quotes.filter((_, i) => i !== idx) })} className="btn btn-danger">Delete</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {adminTab === 'security' && (
                      <div className="stack-md">
                        <div className="sub-box max-w-md stack-sm">
                          <div>
                            <h4 className="sub-heading">Change Admin Security PIN</h4>
                            <p className="sub-note">Update your credential login PIN (minimum 4 characters).</p>
                          </div>
                          <div className="grid-2">
                            <div className="form-group"><label>Current PIN</label><input type="password" value={pinForm.current} onChange={(e) => setPinForm({ ...pinForm, current: e.target.value })} placeholder="Current PIN" className="form-input" /></div>
                            <div className="form-group"><label>New PIN</label><input type="password" value={pinForm.next} onChange={(e) => setPinForm({ ...pinForm, next: e.target.value })} placeholder="New PIN" className="form-input" /></div>
                            <div className="form-group col-span-2"><label>Confirm New PIN</label><input type="password" value={pinForm.confirm} onChange={(e) => setPinForm({ ...pinForm, confirm: e.target.value })} placeholder="Re-enter New PIN" className="form-input" /></div>
                          </div>
                          {pinFeedback.text && <p className={pinFeedback.type === 'error' ? 'alert-error' : 'toast-success'}>{pinFeedback.text}</p>}
                          <div><button type="button" onClick={handleChangePin} className="btn btn-navy">Update Security PIN</button></div>
                        </div>

                        <div className="sub-box-sky stack-sm">
                          <h4 className="sub-heading">Firebase Real-Time Cloud Configuration</h4>
                          <p className="sub-note">Paste your Firebase Web App JSON config below to sync all settings, PIN, certificates & quotes across devices.</p>
                          <textarea rows="5" value={fbConfigText} onChange={(e) => setFbConfigText(e.target.value)} placeholder='{"apiKey": "...", "authDomain": "...", "projectId": "...", "storageBucket": "...", "messagingSenderId": "...", "appId": "..."}' className="form-input font-mono" />
                          <div className="btn-row">
                            <button type="button" onClick={() => {
                              try {
                                JSON.parse(fbConfigText.trim());
                                localStorage.setItem('links2000_firebase_cfg', fbConfigText.trim());
                                connectFirebaseFromString(fbConfigText.trim());
                                persistSiteData(siteData);
                                alert('Firebase connected and synced.');
                              } catch {
                                alert('Invalid JSON format.');
                              }
                            }} className="btn btn-teal">Connect Firebase Cloud</button>
                            <button type="button" onClick={() => {
                              if (window.confirm('Reset all data to factory defaults?')) {
                                setActivePin(INITIAL_PIN);
                                localStorage.setItem('links2000_custom_pin', INITIAL_PIN);
                                persistSiteData(defaultSiteData, INITIAL_PIN);
                              }
                            }} className="btn btn-danger">Reset Default Data</button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="site-footer">
        <div className="container footer-inner">
          <span>© 2026 Links2000 Calibration & Testing Laboratory • {siteData.address}</span>
          <div className="footer-links">
            <button type="button" onClick={() => navigateTo('home')}>Home</button>
            <button type="button" onClick={() => navigateTo('services')}>Services</button>
            <button type="button" onClick={() => navigateTo('verify')}>Verify</button>
            <button type="button" onClick={() => navigateTo('admin')} className="footer-admin">Admin</button>
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp */}
      <a href={`https://wa.me/${siteData.waNumber}`} target="_blank" rel="noopener noreferrer" className="whatsapp-float">
        <svg className="icon-md" fill="currentColor" viewBox="0 0 24 24"><path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.006c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86s.274.072.376-.043c.101-.116.433-.506.549-.68.116-.173.231-.145.39-.087s1.011.477 1.184.564.289.13.332.202c.045.072.045.419-.1.824z"/></svg>
        <span>WhatsApp Lab</span>
      </a>
    </div>
  );
}
