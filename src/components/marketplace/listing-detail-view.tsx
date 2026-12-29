import Link from "next/link";
import { BadgeCheck, MapPin, Star, Users, ChevronRight, Clock3 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/utils";
import { resolvePublicListingCover, getVendorProfileImages } from "@/lib/images";
import { parseListingMetadata } from "@/lib/listing-metadata";
import { getEnabledPackages, packageBasePrice } from "@/lib/vendor-packages";
import { extractProfileContent } from "@/lib/vendor-profile-content";
import { ListingGalleryHero } from "@/components/marketplace/listing-gallery-hero";
import { ListingActions } from "@/components/marketplace/listing-actions";
import { MobileBookingBar } from "@/components/marketplace/mobile-booking-bar";
import { ListingPortfolio, ListingReviews } from "@/components/marketplace/listing-gallery";
import { VendorPackagesSection } from "@/components/marketplace/vendor-packages";
import { ShareListingButton } from "@/components/marketplace/share-listing-button";
import { VenueOfferingsDisplay } from "@/components/marketplace/venue-offerings-display";
import { ExpandableText } from "@/components/marketplace/expandable-text";
import { ProfileFaqSection } from "@/components/marketplace/profile-faq";
import { ServiceRequirementsSection } from "@/components/marketplace/service-requirements";
import { ServiceAreasSection } from "@/components/marketplace/service-areas";
import { ServicesOfferedSection } from "@/components/marketplace/services-offered";
import { TrackVendorView } from "@/components/marketplace/track-vendor-view";
import type { getPublishedListingBySlug } from "@/core/search-engine/listings";
import { isPersonnelVendorCategory } from "@/lib/personnel-pricing";

type ListingData = NonNullable<Awaited<ReturnType<typeof getPublishedListingBySlug>>>;

function collectGalleryImages(listing: ListingData) {
  const vendorImages = getVendorProfileImages(listing.vendor.metadata);
  const vendorCover = vendorImages.coverImageUrl;
  const avatar = listing.vendor.user?.avatarUrl;

  const fromPortfolio = listing.portfolioMedia.map((m) => m.url);
  const fromVendor = listing.vendor.portfolioMedia.map((m) => m.url);
  const fromListing = [listing.coverImage, ...listing.images].filter((u): u is string =>
    Boolean(u)
  );

  const ordered = [
    ...(vendorCover ? [vendorCover] : []),
    ...fromListing,
    ...fromPortfolio,
    ...fromVendor,
    ...(avatar ? [avatar] : []),
  ];

  return ordered.filter((url, i, arr) => arr.indexOf(url) === i);
}

export function ListingDetailView({ listing }: { listing: ListingData }) {
  const { vendor } = listing;
  const meta = parseListingMetadata(listing.metadata);
  const packages = getEnabledPackages(vendor.metadata);
  const content = extractProfileContent(vendor.metadata, listing.city);
  const cover = resolvePublicListingCover(listing, vendor);
  const gallery = collectGalleryImages(listing);
  const amenities = listing.venueDetails?.amenities ?? [];
  const services = meta.services;
  const isVenue = listing.type === "VENUE";
  const businessName = vendor.businessName.trim() || listing.title;
  const serviceContext = listing.title.trim() !== businessName ? listing.title : null;
  const startingPrice = packages.length
    ? Math.min(...packages.map(packageBasePrice))
    : listing.priceMin;
  const preferences = (vendor.metadata as Record<string, unknown> | null)?.preferences;
  const preferenceRecord =
    preferences && typeof preferences === "object"
      ? (preferences as Record<string, unknown>)
      : null;
  const informationalCancellationPolicy =
    typeof preferenceRecord?.cancellationPolicy === "string"
      ? preferenceRecord.cancellationPolicy.trim()
      : "";
  const availableServices = content.servicesOffered.length
    ? content.servicesOffered
    : !isVenue
      ? services
      : [];
  const experience =
    typeof (vendor.metadata as Record<string, unknown> | null)?.experience === "string"
      ? String((vendor.metadata as Record<string, unknown>).experience)
      : "";

  const portfolioItems = [
    ...listing.portfolioMedia,
    ...vendor.portfolioMedia.filter((m) => !listing.portfolioMedia.some((lm) => lm.id === m.id)),
  ];

  return (
    <div className="-mx-4 pb-24 sm:mx-0 lg:pb-0">
      <TrackVendorView vendorId={vendor.id} listingId={listing.id} source="listing" />
      <nav className="mb-4 flex flex-wrap items-center gap-1 px-4 text-sm text-muted-foreground sm:px-0">
        <Link href="/marketplace" className="hover:text-foreground">
          Marketplace
        </Link>
        <ChevronRight className="h-4 w-4" />
        <Link
          href={`/marketplace?category=${listing.category.slug}`}
          className="hover:text-foreground"
        >
          {listing.category.name}
        </Link>
        <ChevronRight className="h-4 w-4" />
        <span className="truncate text-foreground">{businessName}</span>
      </nav>

      <div className="px-4 sm:px-0">
        <ListingGalleryHero images={gallery.length ? gallery : [cover]} title={businessName} />
      </div>

      <div className="mt-8 grid gap-10 px-4 lg:grid-cols-[1fr_340px] lg:items-start lg:gap-12 sm:px-0">
        <div className="min-w-0 space-y-10">
          <header>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="capitalize">
                {listing.type === "VENUE" ? "Event venue" : "Service"}
              </Badge>
              {listing.verified && (
                <Badge variant="verified">
                  <BadgeCheck className="h-3 w-3" /> Verified
                </Badge>
              )}
              {listing.featured && <Badge variant="featured">Featured</Badge>}
              <Badge variant="secondary">{listing.category.name}</Badge>
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold md:text-4xl">{businessName}</h1>
            {serviceContext && (
              <p className="mt-1 text-base font-medium text-muted-foreground">{serviceContext}</p>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-5 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <MapPin className="h-4 w-4" />
                  {listing.venueDetails?.address ?? listing.city}
                </span>
                <span className="flex items-center gap-1.5 text-amber-500">
                  <Star className="h-4 w-4 fill-amber-400" />
                  {listing.ratingAvg.toFixed(1)} ({listing.reviewCount} reviews)
                </span>
                {experience ? (
                  <span className="flex items-center gap-1.5">
                    <Clock3 className="h-4 w-4" />
                    {experience} experience
                  </span>
                ) : null}
                {isVenue && listing.venueDetails?.capacity ? (
                  <span className="flex items-center gap-1.5">
                    <Users className="h-4 w-4" />
                    Up to {listing.venueDetails.capacity} guests
                  </span>
                ) : null}
              </div>
              <ShareListingButton title={businessName} className="hidden sm:inline-flex" />
            </div>

            <div
              className="mt-5 rounded-2xl border border-border p-4 lg:hidden"
              style={{
                background:
                  "linear-gradient(135deg,rgba(122,46,61,0.04) 0%,rgba(229,223,217,0.12) 100%)",
              }}
            >
              <ListingActions
                listingId={listing.id}
                listingSlug={listing.slug}
                listingTitle={listing.title}
                vendorId={vendor.id}
                slug={vendor.slug}
                priceMin={listing.priceMin}
                priceMax={listing.priceMax}
                isVenue={isVenue}
                showPrice
                packages={packages}
                vendorCategory={vendor.category}
                availableServices={availableServices}
                hidePrimaryActions
                showAvailability
                vendorAvailability={vendor.availability}
              />
            </div>
          </header>

          <section>
            <h2 className="font-display text-xl font-semibold">
              About this {isVenue ? "venue" : "service"}
            </h2>
            <div className="mt-4">
              <ExpandableText text={listing.description} />
            </div>
          </section>

          {!isVenue && <VendorPackagesSection packages={packages} priceUnitLabel={isPersonnelVendorCategory(vendor.category) ? "per person" : undefined} />}

          {isVenue && (
            <VenueOfferingsDisplay
              capacity={listing.venueDetails?.capacity}
              address={listing.venueDetails?.address}
              city={listing.city}
              amenities={amenities}
              services={services}
            />
          )}

          {!isVenue && (
            <ServicesOfferedSection
              services={availableServices}
              title="Services"
            />
          )}

          {!isVenue && <ServiceAreasSection area={content.serviceArea} />}

          {isVenue && <VendorPackagesSection packages={packages} />}

          <ListingPortfolio items={portfolioItems} />

          {informationalCancellationPolicy && (
            <section className="rounded-2xl border border-border bg-muted/30 p-6">
              <h2 className="font-display text-xl font-semibold">Cancellation policy</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Vendor-provided information. Package-specific cancellation terms are shown when you view a package.
              </p>
              <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                {informationalCancellationPolicy}
              </p>
            </section>
          )}

          <ProfileFaqSection faqs={content.faqs} />
          <ServiceRequirementsSection requirements={content.serviceRequirements} />

          {vendor.bio?.trim() && (
            <section className="rounded-2xl border border-border bg-card p-6">
              <h2 className="font-display text-xl font-semibold">About the vendor</h2>
              <div className="mt-4">
                <ExpandableText text={vendor.bio} />
              </div>
            </section>
          )}

          {meta.termsAndConditions && (
            <section className="rounded-2xl border border-border bg-muted/30 p-6">
              <h2 className="font-display text-xl font-semibold">Terms &amp; conditions</h2>
              <div className="mt-4">
                <ExpandableText text={meta.termsAndConditions} maxChars={360} />
              </div>
            </section>
          )}

          <ListingReviews
            reviews={listing.reviews}
            ratingAvg={listing.ratingAvg}
            reviewCount={listing.reviewCount}
          />
        </div>

        <aside className="hidden lg:sticky lg:top-24 lg:block">
          <div
            className="space-y-5 rounded-2xl border border-border p-6 shadow-sm"
            style={{
              background:
                "linear-gradient(135deg,rgba(122,46,61,0.04) 0%,rgba(229,223,217,0.12) 100%)",
            }}
          >
            <div>
              <p className="text-sm text-muted-foreground">Starting from{isPersonnelVendorCategory(vendor.category) ? " per person" : ""}</p>
              <p className="font-display text-2xl font-bold text-primary">
                {formatCurrency(startingPrice)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {isVenue ? "Per event · paid in full to book" : "Custom packages available"}
              </p>
            </div>

            <ListingActions
              listingId={listing.id}
              listingSlug={listing.slug}
              listingTitle={listing.title}
              vendorId={vendor.id}
              slug={vendor.slug}
              priceMin={listing.priceMin}
              priceMax={listing.priceMax}
              isVenue={isVenue}
              packages={packages}
              vendorCategory={vendor.category}
              availableServices={availableServices}
              showAvailability
              vendorAvailability={vendor.availability}
            />
          </div>
        </aside>
      </div>

      <MobileBookingBar
        listingId={listing.id}
        listingSlug={listing.slug}
        listingTitle={listing.title}
        vendorId={vendor.id}
        slug={vendor.slug}
        priceMin={listing.priceMin}
        priceMax={listing.priceMax}
        isVenue={isVenue}
        packages={packages}
        vendorCategory={vendor.category}
        availableServices={availableServices}
      />
    </div>
  );
}
