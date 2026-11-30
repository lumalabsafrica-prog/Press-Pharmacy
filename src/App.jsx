import { useEffect, useState } from "react";
import "./style.css";

const paths = {
  home:<><path d="m3 10 9-7 9 7"/><path d="M5 9v12h14V9M9 21v-7h6v7"/></>,
  calendar:<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h.01M12 14h.01M16 14h.01"/></>,
  user:<><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  heart:<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l7.8-7.5a5.5 5.5 0 0 0 1-8.9Z"/>,
  pill:<><path d="m10.5 20.5 10-10a5.7 5.7 0 0 0-8-8l-10 10a5.7 5.7 0 0 0 8 8Z"/><path d="m8 8 8 8"/></>,
  clinic:<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5M12 8v5m-2.5-2.5h5"/>,
  shield:<><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
  arrow:<path d="M7 17 17 7M7 7h10v10"/>, phone:<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.7L7.7 9.5a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 1.7-.6l2.8.5a2 2 0 0 1 1.5 2.8Z"/>,
  pin:<><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,clock:<><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></>,baby:<><circle cx="12" cy="8" r="5"/><path d="M7 14c-2 1-3 3-3 5m13-5c2 1 3 3 3 5M9 8h.01M15 8h.01M10 11h4"/></>,activity:<path d="M3 12h4l3-8 4 16 3-8h4"/>,menu:<path d="M4 6h16M4 12h16M4 18h16"/>,close:<path d="m18 6-12 12M6 6l12 12"/>
};
function Icon({name}) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]||paths.heart}</svg>; }
function Eyebrow({children,dark=false}) { return <div className={"eyebrow "+(dark?"dark":"")}><i/>{children}</div>; }
const services=[["pill","Pharmacy services","Everyday health essentials and friendly guidance from a caring pharmacy team."],["clinic","Clinic services","A welcoming place to ask questions and get support for your health needs."],["heart","Family health","Thoughtful care and practical support for every stage of family life."],["shield","Health guidance","Clear information to help you make confident, informed decisions."]];
const categories=[["activity","Cold, flu & pain","Everyday symptom support"],["heart","Wellness","Vitamins and wellbeing"],["baby","Mother & child","Care for growing families"],["shield","Personal care","Daily health essentials"]];
export default function App(){
 const [menuOpen,setMenuOpen]=useState(false);
 const [introVisible,setIntroVisible]=useState(true);
 useEffect(()=>{ const timer=window.setTimeout(()=>setIntroVisible(false),3300); return ()=>window.clearTimeout(timer); },[]);
 const closeMenu=()=>setMenuOpen(false);
 return <>
  {introVisible && <div className="intro-splash" role="status" aria-label="Press Care loading">
   <svg className="intro-filter-defs" aria-hidden="true"><filter id="press-care-wave"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.08" numOctaves="1" seed="8" result="noise"><animate attributeName="baseFrequency" dur="1.4s" values="0.012 0.08;0.025 0.16;0.012 0.08" repeatCount="1"/></feTurbulence><feDisplacementMap in="SourceGraphic" in2="noise" scale="15" xChannelSelector="R" yChannelSelector="G"/></filter></svg><div className="intro-logo-stage">
    <div className="intro-emblem"><img src="/press-care-logo.webp" alt="" /></div>
    <div className="intro-wordmark"><img src="/press-care-logo.webp" alt="Press Care — Care when it matters" /></div>
   </div>
  </div>}
  <a className="skip-link" href="#main-content">Skip to content</a>
  <div className="topline"><span><Icon name="shield"/> Caring for our community, every day</span><a href="#contact">Need help? Get in touch <Icon name="arrow"/></a></div>
  <header className="header">
   <a className="brand" href="#" aria-label="Press Care home"><img src="/press-care-logo.webp" alt="Press Care — Care when it matters"/></a>
   <button className="menu-toggle" onClick={()=>setMenuOpen(v=>!v)} aria-label={menuOpen?"Close navigation":"Open navigation"} aria-controls="primary-navigation" aria-expanded={menuOpen}><Icon name={menuOpen?"close":"menu"}/></button>
   <nav className={"nav "+(menuOpen?"nav-open":"")} id="primary-navigation" aria-label="Main navigation"><a href="#services" onClick={closeMenu}>Our services</a><a href="#shop" onClick={closeMenu}>Health essentials</a><a href="#about" onClick={closeMenu}>About us</a><a href="#contact" onClick={closeMenu}>Contact</a><a className="nav-cta" href="#contact" onClick={closeMenu}>Talk to our team <Icon name="arrow"/></a></nav>
  </header>
  <main id="main-content">
   <section className="hero"><div className="hero-content"><Eyebrow>YOUR HEALTH, OUR PRIORITY</Eyebrow><h1>Care that puts<br/><em>you first.</em></h1><p className="hero-lede">From everyday pharmacy needs to thoughtful clinic support, we're here to make caring for your health feel simpler.</p><div className="hero-actions"><a className="button button-primary" href="#services">Explore our services <span>→</span></a><a className="text-link" href="#about">Get to know us ↗</a></div><div className="hero-trust"><span className="trust-icon"><Icon name="shield"/></span><div><strong>Care you can feel confident in</strong><small>Friendly guidance. A human touch.</small></div></div></div>
    <div className="hero-visual"><div className="visual-orbit orbit-one"/><div className="visual-orbit orbit-two"/><div className="visual-glow"/><div className="hero-photo"><div className="photo-label"><i/> HERE FOR YOUR HEALTH</div><div className="photo-message">A little more care<br/>goes a long way.</div></div><div className="floating-card card-top"><span className="float-icon"><Icon name="heart"/></span><span><b>People first</b><small>Always</small></span></div><div className="floating-card card-bottom"><span className="float-icon"><Icon name="clock"/></span><span><b>Here when it matters</b><small>Support you can count on</small></span></div><div className="hero-stamp">PRESS <Icon name="heart"/> CARE</div></div>
    <div className="hero-bottom-note"><span>01 / 04</span><i/><span>HEALTH • FAMILY • COMMUNITY</span></div>
   </section>
   <section className="intro-strip" id="about"><div className="intro-kicker">A BETTER KIND OF CARE</div><p>Good healthcare starts with <strong>being heard.</strong> We believe in clear guidance, genuine kindness and making every visit count.</p><a href="#contact" aria-label="Contact Press Care">↗</a></section>
   <section className="section services-section" id="services"><div className="section-heading"><div><Eyebrow dark>HOW WE CAN HELP</Eyebrow><h2>Care for the things<br/><em>that matter most.</em></h2></div><p>Practical health support, delivered with warmth, respect and attention to you.</p></div><div className="service-grid">{services.map(([ic,title,desc],i)=><article className="service-card" key={title}><div className="service-card-top"><span className="service-icon"><Icon name={ic}/></span><span className="service-number">0{i+1}</span></div><h3>{title}</h3><p>{desc}</p><a href="#contact" aria-label={"Ask about "+title}>↗</a></article>)}</div></section>
   <section className="shop-section" id="shop"><div className="shop-copy"><Eyebrow>EVERYDAY HEALTH</Eyebrow><h2>Small essentials.<br/><em>Big peace of mind.</em></h2><p>Explore the health categories we're preparing to make easier to access. Our team can help you choose what is appropriate for your needs.</p><a className="button button-light" href="#contact">Ask our pharmacy team <span>→</span></a><small className="shop-disclaimer">Product availability and suitability should be confirmed with our pharmacy team.</small></div><div className="category-grid">{categories.map(([ic,title,desc])=><a className="category-card" href="#contact" key={title}><span className="category-icon"><Icon name={ic}/></span><strong>{title}</strong><small>{desc}</small><span className="category-arrow">↗</span></a>)}</div></section>
   <section className="promise-section"><div className="promise-mark">✳</div><div><Eyebrow dark>THE PRESS CARE PROMISE</Eyebrow><h2>Healthcare should feel<br/><em>human. Always.</em></h2></div><p>We want every person who reaches out to feel welcomed, respected and supported. That's what “Care when it matters” means to us.</p></section>
   <section className="contact-section" id="contact"><div className="contact-main"><Eyebrow>LET'S TALK</Eyebrow><h2>We're here<br/>to <em>listen.</em></h2><p>Have a question or need help finding the right service? Reach out to our team.</p><div className="contact-details"><div><Icon name="phone"/> Contact details coming soon</div><div><Icon name="pin"/> Visit information coming soon</div></div></div><div className="contact-panel"><div className="panel-icon"><Icon name="heart"/></div><h3>Stay connected</h3><p>We’re preparing more ways to reach and hear from our community. Check back soon for updates from Press Care.</p><div className="coming-soon"><span/> More ways to connect are coming soon</div><a className="panel-link" href="#services">Explore our services <span>→</span></a></div></section>
  </main>
  <footer className="footer"><a className="brand footer-brand" href="#"><img src="/press-care-logo.webp" alt="Press Care — Care when it matters"/></a><span>© {new Date().getFullYear()} Press Care. All rights reserved.</span><a href="#">Back to top ↑</a></footer>
  <nav className="bottom-dock" aria-label="Quick navigation">
   <a href="#main-content" className="dock-link"><Icon name="home"/><span>Home</span></a>
   <a href="#shop" className="dock-link"><Icon name="pill"/><span>Pharmacy</span></a>
   <a href="#contact" className="dock-link"><Icon name="calendar"/><span>Appointments</span></a>
   <a href="#about" className="dock-link"><Icon name="user"/><span>Profile</span></a>
  </nav>
 </>;
}
