import type { ResolvingMetadata } from "next";
import { TruHuddleLandingClient } from "@/components/landing/truhuddle/landing-client";
import { StructuredData } from "@/components/marketing/structured-data";
import { localizedMetadata } from "@/i18n/metadata";

export const dynamicParams = false;

export async function generateMetadata(_props: unknown, parent: ResolvingMetadata) {
  return localizedMetadata({
    title: "AI customer support for modern businesses | TruHuddle",
    description:
      "Help customers inside your website or app with live chat, a shared team inbox, approved knowledge and AI agents that can hand off to people.",
    alternates: { canonical: "/", types: (await parent).alternates?.types ?? undefined },
  });
}

const softwareLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "TruHuddle",
  url: "https://truhuddle.com",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  description:
    "Customer support for websites and apps, with a shared inbox, live chat, knowledge base and optional AI agents.",
  featureList: [
    "Live customer chat",
    "Shared support inbox",
    "Agent assignment and transfers",
    "Customer contacts",
    "Approved knowledge base",
    "Support analytics",
  ],
  publisher: { "@type": "Organization", name: "Retina Labs Company" },
};

export default function HomePage() {
  return (
    <>
      <link rel="stylesheet" href="/styles/truhuddle/ui-guidelines.css" precedence="truhuddle" />
      <link rel="stylesheet" href="/styles/truhuddle/base.css" precedence="truhuddle" />
      <link rel="stylesheet" href="/styles/truhuddle/landing-hero.css" precedence="truhuddle" />
      <link rel="stylesheet" href="/styles/truhuddle/landing-page.css" precedence="truhuddle" />
      <link rel="stylesheet" href="/styles/truhuddle/fonts-shell.css" precedence="truhuddle" />
      <link
        rel="preload"
        as="image"
        href="/assets/landing/hero-nature.webp"
        imageSrcSet="/assets/landing/hero-nature-small.webp 640w, /assets/landing/hero-nature.webp 1200w"
        imageSizes="(max-width: 767px) 100vw, 55vw"
      />
      <link rel="preload" as="image" href="/assets/landing/support-inbox-preview-5ef91ba437.webp" />
      <link rel="preload" as="image" href="/assets/truhuddle-logo.svg" />
      <StructuredData data={softwareLd} />
      <TruHuddleLandingClient />
    </>
  );
}
