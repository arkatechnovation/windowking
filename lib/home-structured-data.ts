import { SITE_ORIGIN } from "./canonical-url";

const homeUrl = `${SITE_ORIGIN}/`;
const organizationId = `${homeUrl}#organization`;
const logo = `${homeUrl}window-king-logo-640w.webp`;

const businessDetails = {
  name: "Window King",
  url: homeUrl,
  logo,
  telephone: "+91-7065500903",
  email: "info@windowking.in",
  address: {
    "@type": "PostalAddress",
    streetAddress: "Plot No. 2121, Main Road, near Ukulei, Chaka, Astaranga",
    addressLocality: "Kantapada",
    addressRegion: "Odisha",
    postalCode: "752109",
    addressCountry: "IN",
  },
  sameAs: [
    "https://in.linkedin.com/company/upvc-window-king",
    "https://www.youtube.com/@windowkingupvc",
    "https://www.instagram.com/upvcwindowking",
    "https://www.facebook.com/windowkingupvc/",
  ],
  areaServed: [
    { "@type": "City", name: "Bhubaneswar" },
    { "@type": "City", name: "Cuttack" },
    { "@type": "City", name: "Puri" },
    { "@type": "State", name: "Odisha" },
    { "@type": "Country", name: "India" },
  ],
};

function productOffer(product: { name: string; url?: string }) {
  return {
    "@type": "Offer",
    itemOffered: { "@type": "Product", ...product },
  };
}

export const homeStructuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": organizationId,
      ...businessDetails,
      legalName: "WINDOW KING PRIVATE LIMITED",
      description: "Window King is a uPVC window manufacturer in Odisha, specialising in customised uPVC sliding windows, casement windows, fixed windows, villa windows, combination windows, aluminium windows and doors. Established in 2021, the company provides advanced manufacturing, factory-tested quality and professional installation services across Bhubaneswar, Cuttack and Puri, along with nationwide product supply across India.",
      foundingDate: "2021",
      brand: { "@type": "Brand", name: businessDetails.name, logo },
      contactPoint: {
        "@type": "ContactPoint",
        telephone: businessDetails.telephone,
        email: businessDetails.email,
        contactType: "Customer Support",
        areaServed: { "@type": "State", name: "Odisha" },
        availableLanguage: ["English", "Hindi", "Odia"],
      },
      knowsAbout: [
        "uPVC Window Manufacturing",
        "uPVC Window Designs",
        "uPVC Sliding Windows",
        "uPVC Sliding Window Pricing",
        "uPVC Casement Windows",
        "uPVC Fixed Windows",
        "uPVC Villa Windows",
        "uPVC Combination Windows",
        "uPVC Doors",
        "Aluminium Windows",
        "Aluminium Doors",
        "Customised Window and Door Manufacturing",
        "Energy Efficient Windows",
        "Weather Resistant Windows",
        "Window and Door Installation",
      ],
    },
    {
      "@type": "LocalBusiness",
      "@id": `${homeUrl}#localbusiness`,
      ...businessDetails,
      description: "Window King is a manufacturer and supplier of customised uPVC windows in Bhubaneswar, Cuttack and Puri, offering aluminium windows in Bhubaneswar and other parts of Odisha. The company specialises in customised window designs, precision manufacturing, professional installation across Odisha and nationwide product delivery across India.",
      parentOrganization: { "@id": organizationId },
      geo: { "@type": "GeoCoordinates", latitude: 19.986756, longitude: 86.24509 },
      hasMap: "https://maps.app.goo.gl/T6iiVw8qCjozFFNz7",
      openingHoursSpecification: {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
        opens: "09:30",
        closes: "18:30",
      },
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "uPVC and Aluminium Window and Door Solutions",
        itemListElement: [
          {
            "@type": "OfferCatalog",
            name: "uPVC Window and Door Series",
            itemListElement: [
              { name: "uPVC Sliding Windows", url: `${homeUrl}products/upvc/upvc-sliding-window` },
              { name: "uPVC Casement Windows" },
              { name: "uPVC Fixed Windows" },
              { name: "uPVC Villa Windows" },
              { name: "uPVC Combination Windows" },
              { name: "uPVC Doors" },
            ].map(productOffer),
          },
          {
            "@type": "OfferCatalog",
            name: "Aluminium Window and Door Series",
            itemListElement: [{ name: "Aluminium Windows" }, { name: "Aluminium Doors" }].map(productOffer),
          },
          {
            "@type": "Offer",
            itemOffered: {
              "@type": "Service",
              name: "Window and Door Installation Services",
              areaServed: { "@type": "State", name: "Odisha" },
            },
          },
        ],
      },
    },
  ],
};
