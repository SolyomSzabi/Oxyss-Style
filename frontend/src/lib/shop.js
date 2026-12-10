// Fixed facts about the shop that are the same in every language.
export const SHOP = {
  // Also written out in public/robots.txt.
  siteUrl: 'https://oxyss-style.vercel.app',
  phoneDisplay: '+40 741 161 016',
  phoneHref: 'tel:+40741161016',
  email: 'oxyssstyle@gmail.com',
  mapsUrl: 'https://maps.google.com/?q=Str.+Ratinului+959,+Crasna,+S%C4%83laj,+Rom%C3%A2nia',
  geo: { latitude: 47.16383, longitude: 22.86646 },
  social: [
    { name: 'Facebook', href: 'https://www.facebook.com/Oxystylemcrew/' },
    { name: 'Instagram', href: 'https://www.instagram.com/__oxyss' },
    { name: 'TikTok', href: 'https://www.tiktok.com/@oxyss_style' },
  ],
  developer: {
    name: 'Sólyom Szabolcs',
    phoneDisplay: '+40 757 630 225',
    phoneHref: 'tel:+40757630225',
  },
}

export const NAV_LINKS = [
  { to: '/', key: 'nav.home' },
  { to: '/services', key: 'nav.services' },
  { to: '/gallery', key: 'nav.gallery' },
  { to: '/contact', key: 'nav.contact' },
]
