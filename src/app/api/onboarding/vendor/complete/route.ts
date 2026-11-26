import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, hasCurrentLegalAcceptance } from "@/lib/auth";
import { jsonOk, jsonError } from "@/lib/api-response";
import { loadVendorDraft, saveVendorDraft } from "@/lib/vendor-onboarding/persist";
import { parseDraft } from "@/lib/vendor-onboarding/types";
import { upsertPublishedVendorListing } from "@/lib/vendor-listings";
import { vendorPackageDraftsSchema } from "@/lib/vendor-onboarding/package-schema";
import { derivePackageStartingPrice, packagesForOnboardingPrice } from "@/lib/vendor-onboarding/pricing";
import { syncListingPortfolioMedia } from "@/lib/vendor-media-server";
import { generateVendorSeo } from "@/lib/vendor-onboarding/seo";
import { buildAmenitiesPayload, buildServicesPayload } from "@/lib/venue-offerings";
import { normalizeCancellationPolicy } from "@/lib/vendor-packages";
import { isPersonnelVendorCategory } from "@/lib/personnel-pricing";
import {
  normalizeFaqs,
  normalizeServiceRequirements,
  normalizeServicesOffered,
} from "@/lib/vendor-profile-content";
import { revalidateTag } from "next/cache";
import type { Prisma } from "@prisma/client";
import { z } from "zod";

const completeSchema = z.object({
  businessKind: z.enum(["VENUE", "SERVICE"]),
  draft: z.unknown().optional(),
});

export async function POST(req: NextRequest) {
  const user = await requireAuth();
  if (!user) return jsonError("Unauthorized", 401);

  if (!(await hasCurrentLegalAcceptance(user.id))) {
    return jsonError("Please review and accept Evendor's Terms of Service and Privacy Policy to continue.", 403);
  }

  const parsed = completeSchema.safeParse(await req.json());
  if (!parsed.success) return jsonError(parsed.error.message, 400);

  const { businessKind } = parsed.data;

  try {
    let suppliedDraft = parsed.data.draft;
    if (suppliedDraft) {
      if (typeof suppliedDraft === "object" && suppliedDraft !== null && !Array.isArray(suppliedDraft)) {
        const packages = (suppliedDraft as Record<string, unknown>).packages;
        if (packages !== undefined) {
          const validatedPackages = vendorPackageDraftsSchema.safeParse(packages);
          if (!validatedPackages.success) return jsonError(validatedPackages.error.message, 400);
          suppliedDraft = { ...suppliedDraft, packages: validatedPackages.data };
        }
      }
      await saveVendorDraft(user.id, businessKind, parseDraft(suppliedDraft, businessKind));
    }

    const { draft, vendorId } = await loadVendorDraft(user.id, businessKind);
    if (!vendorId) return jsonError("Save your progress first, then click Publish again.", 400);

    if (!draft.step1.businessName.trim()) return jsonError("Business name is required", 400);
    if (!draft.step8.accountName) return jsonError("Verify your bank account before publishing", 400);

    const primaryService = draft.step3.services.find((s) => s.name && s.priceMin > 0) ?? draft.step3.services[0];
    const seo = generateVendorSeo(draft);

    const existingVendor = await prisma.vendorProfile.findUnique({
      where: { id: vendorId },
      select: { metadata: true, bio: true },
    });
    const prevMeta = (existingVendor?.metadata as Record<string, unknown> | null) ?? {};

    const isServiceVendor = businessKind === "SERVICE";

    // Keep enabled legacy tier packages as well as free-form packages. Empty legacy placeholders
    // are harmless because pricing and public display only use enabled packages with valid prices.
    const realPackages = draft.packages.length > 0
      ? draft.packages
      : undefined;
    const packagesForPrice = packagesForOnboardingPrice(draft.packages, prevMeta.packages);
    const packageStartingPrice = derivePackageStartingPrice(packagesForPrice);
    if (packageStartingPrice === null) {
      return jsonError("Add at least one enabled package with a valid base price before publishing.", 400);
    }

    // Prepare profile content for SERVICE vendors (includes servicesOffered)
    const servicesOffered = isServiceVendor
      ? normalizeServicesOffered(draft.servicesOffered)
      : undefined;
    // FAQs and Service Requirements for BOTH SERVICE and VENUE vendors
    const faqs = normalizeFaqs(draft.faqs);
    const serviceRequirements = normalizeServiceRequirements(draft.serviceRequirements);

    // Prepare structured cancellation policy for SERVICE vendors
    const cancellationPolicy = isServiceVendor
      ? normalizeCancellationPolicy(draft.cancellationPolicy)
      : undefined;

    const vendor = await prisma.vendorProfile.update({
      where: { id: vendorId },
      data: {
        businessName: draft.step1.businessName,
        slug: draft.step1.slug,
        bio: draft.step1.aboutVendor?.trim() || existingVendor?.bio || null,
        city: draft.step2.city,
        country: draft.step2.country,
        businessPhone: draft.step5.businessPhone,
        availability: {
          workingHours: draft.step6.workingHours,
          vacations: draft.step6.vacations,
          vacationMode: draft.step6.vacationMode,
          unavailableDates: draft.step6.unavailableDates,
        } as Prisma.InputJsonValue,
        metadata: {
          ...prevMeta,
          businessKind,
          coverImageUrl: draft.step1.coverImageUrl,
          tagline: draft.step1.tagline,
          experience: draft.step1.yearsExperience,
          teamSize: draft.step1.teamSize,
          languages: draft.step1.languages,
          establishedYear: draft.step1.establishedYear,
          secondaryCategory: draft.step1.secondaryCategory,
          location: draft.step2,
          preferences: draft.step7,
          businessEmail: draft.step5.businessEmail,
          portfolioCategories: draft.step4.portfolioCategories,
          searchOptimization: {
            specialties: draft.step7.specialties,
            keywords: draft.step7.keywords,
            styles: draft.step7.styles,
            tags: draft.step7.tags,
          },
          seo,
          socialLinks: {
            instagram: draft.step5.instagram,
            facebook: draft.step5.facebook,
            tiktok: draft.step5.tiktok,
            youtube: draft.step5.youtube,
            website: draft.step5.website,
          },
          // Legacy services offerings (for backward compatibility)
          servicesOfferings: draft.step3.services,
          // Canonical profile content for BOTH SERVICE and VENUE vendors
          faqs,
          serviceRequirements,
          // Canonical profile content for SERVICE vendors only
          ...(isServiceVendor && servicesOffered !== undefined ? { servicesOffered } : {}),
          // Packages are shared by service vendors and venues.
          ...(realPackages !== undefined ? { packages: realPackages } : {}),
          // Business-level cancellation policy for SERVICE vendors
          ...(cancellationPolicy !== undefined ? { cancellationPolicy } : {}),
          bankAccount: draft.step8.accountName
            ? {
                bankCode: draft.step8.bankCode,
                bankName: draft.step8.bankName,
                accountNumber: draft.step8.accountNumber,
                accountName: draft.step8.accountName,
                verified: true,
                verifiedAt: new Date().toISOString(),
              }
            : prevMeta.bankAccount,
          onboardingComplete: true,
        } as Prisma.InputJsonValue,
      },
    });
    revalidateTag("vendors");

    const listing = await upsertPublishedVendorListing({
      vendorId: vendor.id,
      vendorCategory: vendor.category,
      city: draft.step2.city,
      businessName: draft.step1.businessName,
      bio: draft.step1.description,
      // A listing represents the vendor's business. Services remain offerings, not listing identity.
      listingTitle: draft.step1.businessName,
      listingDescription: primaryService?.description || draft.step1.description,
      priceMin: packageStartingPrice,
      ...(isPersonnelVendorCategory(vendor.category) ? { priceMax: packageStartingPrice } : {}),
      preserveExistingNonzeroPricing: true,
      termsAndConditions: draft.step3.termsAndConditions ?? null,
      coverImage: draft.step1.coverImageUrl ?? undefined,
      featuredImages: draft.step4.featuredImages,
      featuredClips: draft.step4.featuredClips,
      address: draft.step2.address,
      capacity: draft.step3.capacity,
      amenities: buildAmenitiesPayload(draft.step3.amenities ?? [], []),
      services: buildServicesPayload(draft.step3.venueServices ?? [], []),
    });

    await syncListingPortfolioMedia(
      vendor.id,
      listing.id,
      draft.step4.featuredImages,
      draft.step4.featuredClips
    );

    await prisma.user.update({
      where: { id: user.id },
      data: {
        role: "VENDOR",
        onboardingComplete: true,
        city: draft.step2.city,
        fullName: draft.step1.businessName,
        avatarUrl: draft.step1.avatarUrl,
      },
    });

    return jsonOk({
      listing,
      redirectTo: `/listings/${listing.slug}`,
    });
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Could not complete onboarding", 500);
  }
}
