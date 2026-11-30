import "./style.css";

const icon = (name) => {
  const icons = {
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
    pill: '<path d="m10.5 20.5 10-10a5.7 5.7 0 0 0-8-8l-10 10a5.7 5.7 0 0 0 8 8Z"/><path d="m8 8 8 8"/>',
    clinic: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5M12 8v5m-2.5-2.5h5"/>',
    shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
    arrow: '<path d="M7 17 17 7M7 7h10v10"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.7L7.7 9.5a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 1.7-.6l2.8.5a2 2 0 0 1 1.5 2.8Z"/>',
    pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    baby: '<circle cx="12" cy="8" r="5"/><path d="M7 14c-2 1-3 3-3 5m13-5c2 1 3 3 3 5M9 8h.01M15 8h.01M10 11h4"/>',
    activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    close: '<path d="m18 6-12 12M6 6l12 12"/>'
  };
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (icons[name] || icons.heart) + '</svg>';
};

const services = [
  ["pill","Pharmacy services","Everyday health essentials and friendly guidance from a caring pharmacy team."],
  ["clinic","Clinic services","A welcoming place to ask questions and get support for your health needs."],
  ["heart","Family health","Thoughtful care and practical support for every stage of family life."],
  ["shield","Health guidance","Clear information to help you make confident, informed decisions."]
];
const categories = [
  ["activity","Cold, flu & pain","Everyday symptom support"],
  ["heart","Wellness","Vitamins and wellbeing"],
  ["baby","Mother & child","Care for growing families"],
  ["shield","Personal care","Daily health essentials"]
];

document.querySelector("#app").innerHTML = `
  <div class="topline"><span>${icon("shield")} Caring for our community, every day</span><a href="#contact">Need help? Get in touch ${icon("arrow")}</a></div>
  <header class="header">
    <a class="brand" href="#" aria-label="Press Care home"><span class="brand-mark">${icon("heart")}</span><span class="brand-copy"><strong>Press Care</strong><small>CARE WHEN IT MATTERS.</small></span></a>
    <button class="menu-toggle" aria-label="Toggle navigation" aria-expanded="false">${icon("menu")}</button>
    <nav class="nav"><a href="#services">Our services</a><a href="#shop">Health essentials</a><a href="#about">About us</a><a href="#contact">Contact</a><a class="nav-cta" href="#contact">Talk to our team ${icon("arrow")}</a></nav>
  </header>
  <main>
    <section class="hero">
      <div class="hero-content">
        <div class="eyebrow"><i></i> YOUR HEALTH, OUR PRIORITY</div>
        <h1>Care that puts<br><em>you first.</em></h1>
        <p class="hero-lede">From everyday pharmacy needs to thoughtful clinic support, we're here to make caring for your health feel simpler.</p>
        <div class="hero-actions"><a class="button button-primary" href="#services">Explore our services <span>→</span></a><a class="text-link" href="#about">Get to know us ↗</a></div>
        <div class="hero-trust"><span class="trust-icon">${icon("shield")}</span><div><strong>Care you can feel confident in</strong><small>Friendly guidance. A human touch.</small></div></div>
      </div>
      <div class="hero-visual"><div class="visual-orbit orbit-one"></div><div class="visual-orbit orbit-two"></div><div class="visual-glow"></div>
        <div class="hero-photo"><div class="photo-label"><i></i> HERE FOR YOUR HEALTH</div><div class="photo-message">A little more care<br>goes a long way.</div></div>
        <div class="floating-card card-top"><span class="float-icon">${icon("heart")}</span><span><b>People first</b><small>Always</small></span></div>
        <div class="floating-card card-bottom"><span class="float-icon">${icon("clock")}</span><span><b>Here when it matters</b><small>Support you can count on</small></span></div>
        <div class="hero-stamp">PRESS ${icon("heart")} CARE</div>
      </div>
      <div class="hero-bottom-note"><span>01 / 04</span><i></i><span>HEALTH • FAMILY • COMMUNITY</span></div>
    </section>
    <section class="intro-strip" id="about"><div class="intro-kicker">A BETTER KIND OF CARE</div><p>Good healthcare starts with <strong>being heard.</strong> We believe in clear guidance, genuine kindness and making every visit count.</p><a href="#contact">↗</a></section>
    <section class="section services-section" id="services">
      <div class="section-heading"><div><div class="eyebrow dark"><i></i> HOW WE CAN HELP</div><h2>Care for the things<br><em>that matter most.</em></h2></div><p>Practical health support, delivered with warmth, respect and attention to you.</p></div>
      <div class="service-grid">${services.map(([ic,title,desc],i)=>`<article class="service-card"><div class="service-card-top"><span class="service-icon">${icon(ic)}</span><span class="service-number">0${i+1}</span></div><h3>${title}</h3><p>${desc}</p><a href="#contact" aria-label="Ask about ${title}">↗</a></article>`).join("")}</div>
    </section>
    <section class="shop-section" id="shop"><div class="shop-copy"><div class="eyebrow"><i></i> EVERYDAY HEALTH</div><h2>Small essentials.<br><em>Big peace of mind.</em></h2><p>Explore the health categories we're preparing to make easier to access. Our team can help you choose what is appropriate for your needs.</p><a class="button button-light" href="#contact">Ask our pharmacy team <span>→</span></a><small class="shop-disclaimer">Product availability and suitability should be confirmed with our pharmacy team.</small></div>
      <div class="category-grid">${categories.map(([ic,title,desc])=>`<a class="category-card" href="#contact"><span class="category-icon">${icon(ic)}</span><strong>${title}</strong><small>${desc}</small><span class="category-arrow">↗</span></a>`).join("")}</div>
    </section>
    <section class="promise-section"><div class="promise-mark">✳</div><div><div class="eyebrow dark">THE PRESS CARE PROMISE</div><h2>Healthcare should feel<br><em>human. Always.</em></h2></div><p>We want every person who reaches out to feel welcomed, respected and supported. That's what “Care when it matters” means to us.</p></section>
    <section class="contact-section" id="contact"><div class="contact-main"><div class="eyebrow"><i></i> LET'S TALK</div><h2>We're here<br>to <em>listen.</em></h2><p>Have a question or need help finding the right service? Reach out to our team.</p><div class="contact-details"><div>${icon("phone")} Contact details coming soon</div><div>${icon("pin")} Visit information coming soon</div></div></div>
      <div class="contact-panel"><div class="panel-icon">${icon("heart")}</div><h3>Stay connected</h3><p>Leave your email and we'll keep you informed as Press Care grows.</p><form id="signup"><label class="sr-only" for="email">Email address</label><input id="email" type="email" placeholder="Your email address" required><button aria-label="Subscribe">→</button></form><small id="signup-note">No spam. Just thoughtful updates.</small></div>
    </section>
  </main>
  <footer class="footer"><a class="brand footer-brand" href="#"><span class="brand-mark">${icon("heart")}</span><span class="brand-copy"><strong>Press Care</strong><small>CARE WHEN IT MATTERS.</small></span></a><span>© ${new Date().getFullYear()} Press Care. All rights reserved.</span><a href="#">Back to top ↑</a></footer>
`;

const menuButton = document.querySelector(".menu-toggle");
const nav = document.querySelector(".nav");
menuButton.addEventListener("click", () => {
  const open = nav.classList.toggle("nav-open");
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.innerHTML = icon(open ? "close" : "menu");
});
nav.querySelectorAll("a").forEach(link => link.addEventListener("click", () => {
  nav.classList.remove("nav-open");
  menuButton.setAttribute("aria-expanded", "false");
  menuButton.innerHTML = icon("menu");
}));
document.querySelector("#signup").addEventListener("submit", event => {
  event.preventDefault();
  document.querySelector("#signup-note").textContent = "Thanks for your interest. Updates will be available soon.";
  event.target.reset();
});
