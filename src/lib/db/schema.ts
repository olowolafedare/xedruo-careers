import { sql } from "drizzle-orm";
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  boolean,
  timestamp,
  integer,
  jsonb,
  uniqueIndex,
  unique,
  index,
  check,
  foreignKey,
} from "drizzle-orm/pg-core";
// Enums
export const companyVerificationStatusEnum = pgEnum(
  "company_verification_status",
  ["pending", "under_review", "information_requested", "approved", "rejected", "suspended"],
);
export const membershipRoleEnum = pgEnum(
  "membership_role",
  ["owner", "admin", "hr_manager", "recruiter", "viewer"],
);
export const membershipStatusEnum = pgEnum(
  "membership_status",
  ["invited", "active", "suspended", "removed"],
);
export const sessionAuthModeEnum = pgEnum(
  "hireuo_session_auth_mode",
  ["central_auth", "local_application_google"],
);
// HIREUO accounts: linked to, but independent from, Xedruo Central Auth.
export const accounts = pgTable(
  "hireuo_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    xedruoIdentityId: text("xedruo_identity_id").notNull().unique(),
    email: text("email"),
    emailVerified: boolean("email_verified").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("hireuo_accounts_email_uidx").on(sql`lower(${table.email})`).where(sql`${table.email} IS NOT NULL`),
  ],
);

export const sessions = pgTable(
  "hireuo_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),

    // SHA-256 hash of the opaque browser cookie
    sessionTokenHash: text("session_token_hash").notNull().unique(),

    authMode: sessionAuthModeEnum("auth_mode").notNull().default("central_auth"),

    // AES-256-GCM encrypted Central Auth tokens; null for local application sessions
    accessTokenEncrypted: text("access_token_encrypted"),
    refreshTokenEncrypted: text("refresh_token_encrypted"),

    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),

    expiresAt: timestamp("expires_at", {
      withTimezone: true,
    }).notNull(),

    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),

    userAgent: text("user_agent"),
    ipAddress: text("ip_address"),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),

    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("hireuo_sessions_account_idx").on(table.accountId),
    index("hireuo_sessions_expiry_idx").on(table.expiresAt),
  ],
);
// Candidate profile
export const candidateProfiles = pgTable(
  "hireuo_candidate_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }).unique(),
    fullName: text("full_name"),
    headline: text("headline"),
    summary: text("summary"),
    phone: text("phone"),
    contactEmail: text("contact_email"),
    country: text("country"),
    state: text("state"),
    city: text("city"),
    linkedinUrl: text("linkedin_url"),
    githubUrl: text("github_url"),
    portfolioUrl: text("portfolio_url"),
    websiteUrl: text("website_url"),
    yearsExperience: integer("years_experience"),
    workplacePreference: text("workplace_preference"),
    searchTiming: text("search_timing"),
    discoverable: boolean("discoverable").notNull().default(false),
    onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
    profilePictureKey: text("profile_picture_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
);
// Recruiter profile
export const recruiterProfiles = pgTable(
  "hireuo_recruiter_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }).unique(),
    fullName: text("full_name"),
    phone: text("phone"),
    onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
);
// Companies
export const companies = pgTable(
  "hireuo_companies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    website: text("website"),
    description: text("description"),
    address: text("address"),
    businessEmail: text("business_email").notNull(),
    contactPhone: text("contact_phone").notNull(),
    registrationNumber: text("registration_number"),
    verificationStatus: companyVerificationStatusEnum("verification_status").notNull().default("pending"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdBy: uuid("created_by").notNull().references(() => accounts.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_companies_verification_status_idx").on(table.verificationStatus),
    check("hireuo_companies_name_not_empty", sql`length(trim(${table.name})) > 0`),
    check("hireuo_companies_slug_not_empty", sql`length(trim(${table.slug})) > 0`),
    check("hireuo_companies_email_valid", sql`${table.businessEmail} ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+[.][A-Z]{2,}$'`),
    check("hireuo_companies_phone_not_empty", sql`length(trim(${table.contactPhone})) > 0`),
    check("hireuo_companies_website_valid", sql`${table.website} IS NULL OR ${table.website} ~* '^https?://[^[:space:]]+$'`),
  ],
);
// Company memberships
export const companyMemberships = pgTable(
  "hireuo_company_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyId: uuid("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
    role: membershipRoleEnum("role").notNull().default("viewer"),
    status: membershipStatusEnum("status").notNull().default("invited"),
    companyEmail: text("company_email"),
    companyEmailVerifiedAt: timestamp("company_email_verified_at", { withTimezone: true }),
    joinedAt: timestamp("joined_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("hireuo_company_memberships_company_account_uidx").on(table.companyId, table.accountId),
    uniqueIndex("hireuo_company_memberships_one_active_owner_uidx").on(table.companyId).where(sql`${table.role} = 'owner' AND ${table.status} = 'active'`),
    uniqueIndex("hireuo_company_memberships_one_active_owner_per_account_uidx").on(table.accountId).where(sql`${table.role} = 'owner' AND ${table.status} = 'active'`),
    index("hireuo_company_memberships_account_status_idx").on(table.accountId, table.status),
    index("hireuo_company_memberships_company_status_idx").on(table.companyId, table.status),
  ],
);
export const jobStatusEnum = pgEnum(
  "job_status",
  ["draft", "pending_review", "published", "paused", "closed", "archived"],
);
export const employmentTypeEnum = pgEnum(
  "employment_type",
  ["full_time", "part_time", "contract", "temporary", "internship", "freelance"],
);
export const workplaceTypeEnum = pgEnum(
  "workplace_type",
  ["onsite", "remote", "hybrid"],
);
export const experienceLevelEnum = pgEnum(
  "experience_level",
  ["entry", "junior", "mid", "senior", "lead", "executive"],
);
export const jobs = pgTable(
  "hireuo_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyId: uuid("company_id").notNull().references(() => companies.id),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description").notNull(),
    responsibilities: text("responsibilities"),
    requirements: text("requirements"),
    employmentType: employmentTypeEnum("employment_type").notNull(),
    workplaceType: workplaceTypeEnum("workplace_type").notNull(),
    location: text("location"),
    countryId: uuid("country_id").references(() => countries.id, { onDelete: "set null" }),
    stateId: uuid("state_id").references(() => states.id, { onDelete: "set null" }),
    cityId: uuid("city_id").references(() => cities.id, { onDelete: "set null" }),
    salaryMin: integer("salary_min"),
    salaryMax: integer("salary_max"),
    salaryCurrency: text("salary_currency"),
    experienceLevel: experienceLevelEnum("experience_level"),
    openings: integer("openings").notNull().default(1),
    applicationDeadline: timestamp("application_deadline", { withTimezone: true }),
    status: jobStatusEnum("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    providerId: uuid("provider_id").references(() => jobProviders.id, { onDelete: "set null" }),
    externalJobId: text("external_job_id"),
    companyName: text("company_name"),
    logoUrl: text("logo_url"),
    originalJobUrl: text("original_job_url"),
    applicationUrl: text("application_url"),
    originalPublishedAt: timestamp("original_published_at", { withTimezone: true }),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    remoteEligibleCountries: jsonb("remote_eligible_countries").$type<string[]>(),
    metaTitle: text("meta_title"),
    metaDescription: text("meta_description"),
    createdBy: uuid("created_by").notNull().references(() => accounts.id),
    updatedBy: uuid("updated_by").references(() => accounts.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_jobs_company_status_idx").on(table.companyId, table.status),
    index("hireuo_jobs_created_at_idx").on(table.createdAt),
    index("hireuo_jobs_deadline_idx").on(table.applicationDeadline),
    index("hireuo_jobs_expires_at_idx").on(table.expiresAt),
    index("hireuo_jobs_country_idx").on(table.countryId),
    index("hireuo_jobs_state_idx").on(table.stateId),
    index("hireuo_jobs_city_idx").on(table.cityId),
    index("hireuo_jobs_provider_idx").on(table.providerId),
    index("hireuo_jobs_workplace_type_idx").on(table.workplaceType),
    check("hireuo_jobs_salary_min_nonnegative", sql`${table.salaryMin} IS NULL OR ${table.salaryMin} >= 0`),
    check("hireuo_jobs_salary_max_nonnegative", sql`${table.salaryMax} IS NULL OR ${table.salaryMax} >= 0`),
    check("hireuo_jobs_salary_range_valid", sql`${table.salaryMin} IS NULL OR ${table.salaryMax} IS NULL OR ${table.salaryMax} >= ${table.salaryMin}`),
    check("hireuo_jobs_openings_positive", sql`${table.openings} > 0`),
  ],
);
export const applicationStatusEnum = pgEnum(
  "application_status",
  ["submitted", "under_review", "shortlisted", "assessment", "interview", "offered", "hired", "rejected", "withdrawn"],
);
export const applications = pgTable(
  "hireuo_applications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id").notNull().references(() => jobs.id),
    candidateAccountId: uuid("candidate_account_id").notNull().references(() => accounts.id),
    status: applicationStatusEnum("status").notNull().default("submitted"),
    coverLetter: text("cover_letter"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("hireuo_applications_job_candidate_uidx").on(table.jobId, table.candidateAccountId),
    unique("hireuo_applications_id_job_key").on(table.id, table.jobId),
    index("hireuo_applications_candidate_status_idx").on(table.candidateAccountId, table.status),
    index("hireuo_applications_job_status_idx").on(table.jobId, table.status),
    check("hireuo_applications_cover_letter_not_blank", sql`${table.coverLetter} IS NULL OR length(trim(${table.coverLetter})) > 0`),
  ],
);
export const applicationStatusHistory = pgTable(
  "hireuo_application_status_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    applicationId: uuid("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
    oldStatus: applicationStatusEnum("old_status"),
    newStatus: applicationStatusEnum("new_status").notNull(),
    changedBy: uuid("changed_by").notNull().references(() => accounts.id),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_application_status_history_application_idx").on(table.applicationId, table.createdAt),
  ],
);
export const candidateDocumentTypeEnum = pgEnum(
  "candidate_document_type",
  ["resume", "identity_document", "certificate", "other", "cover_letter"],
);
export const candidateDocuments = pgTable(
  "hireuo_candidate_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id").notNull().references(() => accounts.id),
    documentType: candidateDocumentTypeEnum("document_type").notNull(),
    originalName: text("original_name").notNull(),
    objectKey: text("object_key").notNull().unique(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    aiStatus: text("ai_status").notNull().default("uploaded"),
    aiError: text("ai_error"),
    aiConversationId: uuid("ai_conversation_id"),
    aiProcessedAt: timestamp("ai_processed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_candidate_documents_account_idx").on(table.accountId),
    check("hireuo_candidate_documents_size_valid", sql`${table.sizeBytes} > 0 AND ${table.sizeBytes} <= 5242880`),
    check("hireuo_candidate_documents_name_not_empty", sql`length(trim(${table.originalName})) > 0`),
    check("hireuo_candidate_documents_key_not_empty", sql`length(trim(${table.objectKey})) > 0`),
    check("hireuo_candidate_documents_mime_not_empty", sql`length(trim(${table.mimeType})) > 0`),
  ],
);
// Structured candidate profile collections, populated from CV extraction or
// edited directly by the candidate. Dates are stored as normalized text
// (YYYY, YYYY-MM, or YYYY-MM-DD) where the CV supplied enough precision.
export const candidateWorkExperiences = pgTable(
  "hireuo_candidate_work_experiences",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").notNull().references(() => candidateProfiles.id, { onDelete: "cascade" }),
    company: text("company").notNull(),
    title: text("title"),
    employmentType: text("employment_type"),
    location: text("location"),
    startDate: text("start_date"),
    endDate: text("end_date"),
    isCurrent: boolean("is_current").notNull().default(false),
    responsibilities: text("responsibilities"),
    achievements: text("achievements"),
    technologies: text("technologies"),
    sortOrder: integer("sort_order").notNull().default(0),
    sourceDocumentId: uuid("source_document_id").references(() => candidateDocuments.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_candidate_work_experiences_profile_idx").on(table.profileId, table.sortOrder),
    uniqueIndex("hireuo_candidate_work_experiences_dedupe_uidx").on(
      table.profileId,
      sql`lower(${table.company})`,
      sql`lower(coalesce(${table.title}, ''))`,
      sql`coalesce(${table.startDate}, '')`,
    ),
    check("hireuo_candidate_work_experiences_company_not_blank", sql`length(trim(${table.company})) > 0`),
  ],
);
export const candidateEducationRecords = pgTable(
  "hireuo_candidate_education",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").notNull().references(() => candidateProfiles.id, { onDelete: "cascade" }),
    institution: text("institution").notNull(),
    degree: text("degree"),
    qualification: text("qualification"),
    fieldOfStudy: text("field_of_study"),
    startDate: text("start_date"),
    endDate: text("end_date"),
    grade: text("grade"),
    achievements: text("achievements"),
    sortOrder: integer("sort_order").notNull().default(0),
    sourceDocumentId: uuid("source_document_id").references(() => candidateDocuments.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_candidate_education_profile_idx").on(table.profileId, table.sortOrder),
    uniqueIndex("hireuo_candidate_education_dedupe_uidx").on(
      table.profileId,
      sql`lower(${table.institution})`,
      sql`lower(coalesce(${table.degree}, ''))`,
      sql`coalesce(${table.startDate}, '')`,
    ),
    check("hireuo_candidate_education_institution_not_blank", sql`length(trim(${table.institution})) > 0`),
  ],
);
export const candidateSkillRecords = pgTable(
  "hireuo_candidate_skills",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").notNull().references(() => candidateProfiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: text("category"),
    proficiency: text("proficiency"),
    evidence: text("evidence"),
    sortOrder: integer("sort_order").notNull().default(0),
    sourceDocumentId: uuid("source_document_id").references(() => candidateDocuments.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_candidate_skills_profile_idx").on(table.profileId, table.sortOrder),
    uniqueIndex("hireuo_candidate_skills_dedupe_uidx").on(
      table.profileId,
      sql`lower(${table.name})`,
      sql`lower(coalesce(${table.category}, ''))`,
    ),
    check("hireuo_candidate_skills_name_not_blank", sql`length(trim(${table.name})) > 0`),
  ],
);
export const candidateCertifications = pgTable(
  "hireuo_candidate_certifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").notNull().references(() => candidateProfiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    issuer: text("issuer"),
    issueDate: text("issue_date"),
    expirationDate: text("expiration_date"),
    credentialId: text("credential_id"),
    credentialUrl: text("credential_url"),
    sortOrder: integer("sort_order").notNull().default(0),
    sourceDocumentId: uuid("source_document_id").references(() => candidateDocuments.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_candidate_certifications_profile_idx").on(table.profileId, table.sortOrder),
    uniqueIndex("hireuo_candidate_certifications_dedupe_uidx").on(
      table.profileId,
      sql`lower(${table.name})`,
      sql`lower(coalesce(${table.issuer}, ''))`,
    ),
    check("hireuo_candidate_certifications_name_not_blank", sql`length(trim(${table.name})) > 0`),
  ],
);
export const candidateProjects = pgTable(
  "hireuo_candidate_projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").notNull().references(() => candidateProfiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    role: text("role"),
    technologies: text("technologies"),
    startDate: text("start_date"),
    endDate: text("end_date"),
    url: text("url"),
    githubUrl: text("github_url"),
    achievements: text("achievements"),
    sortOrder: integer("sort_order").notNull().default(0),
    sourceDocumentId: uuid("source_document_id").references(() => candidateDocuments.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_candidate_projects_profile_idx").on(table.profileId, table.sortOrder),
    uniqueIndex("hireuo_candidate_projects_dedupe_uidx").on(
      table.profileId,
      sql`lower(${table.name})`,
      sql`coalesce(${table.startDate}, '')`,
    ),
    check("hireuo_candidate_projects_name_not_blank", sql`length(trim(${table.name})) > 0`),
  ],
);
export const candidateLanguages = pgTable(
  "hireuo_candidate_languages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").notNull().references(() => candidateProfiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    proficiency: text("proficiency"),
    sortOrder: integer("sort_order").notNull().default(0),
    sourceDocumentId: uuid("source_document_id").references(() => candidateDocuments.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_candidate_languages_profile_idx").on(table.profileId, table.sortOrder),
    uniqueIndex("hireuo_candidate_languages_dedupe_uidx").on(table.profileId, sql`lower(${table.name})`),
    check("hireuo_candidate_languages_name_not_blank", sql`length(trim(${table.name})) > 0`),
  ],
);
export const candidateAwards = pgTable(
  "hireuo_candidate_awards",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").notNull().references(() => candidateProfiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    issuer: text("issuer"),
    date: text("date"),
    description: text("description"),
    sortOrder: integer("sort_order").notNull().default(0),
    sourceDocumentId: uuid("source_document_id").references(() => candidateDocuments.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_candidate_awards_profile_idx").on(table.profileId, table.sortOrder),
    uniqueIndex("hireuo_candidate_awards_dedupe_uidx").on(
      table.profileId,
      sql`lower(${table.name})`,
      sql`coalesce(${table.date}, '')`,
    ),
    check("hireuo_candidate_awards_name_not_blank", sql`length(trim(${table.name})) > 0`),
  ],
);
export const candidateProfessionalActivities = pgTable(
  "hireuo_candidate_professional_activities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").notNull().references(() => candidateProfiles.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("other"),
    title: text("title").notNull(),
    organization: text("organization"),
    date: text("date"),
    description: text("description"),
    url: text("url"),
    sortOrder: integer("sort_order").notNull().default(0),
    sourceDocumentId: uuid("source_document_id").references(() => candidateDocuments.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_candidate_professional_activities_profile_idx").on(table.profileId, table.sortOrder),
    uniqueIndex("hireuo_candidate_professional_activities_dedupe_uidx").on(
      table.profileId,
      sql`lower(${table.kind})`,
      sql`lower(${table.title})`,
    ),
    check("hireuo_candidate_professional_activities_title_not_blank", sql`length(trim(${table.title})) > 0`),
  ],
);
export const savedJobs = pgTable(
  "hireuo_saved_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
    jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("hireuo_saved_jobs_account_job_uidx").on(table.accountId, table.jobId),
    index("hireuo_saved_jobs_account_idx").on(table.accountId),
  ],
);
export const companyDocuments = pgTable(
  "hireuo_company_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyId: uuid("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    documentType: text("document_type").notNull(),
    originalName: text("original_name").notNull(),
    objectKey: text("object_key").notNull().unique(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    uploadedBy: uuid("uploaded_by").notNull().references(() => accounts.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_company_documents_company_idx").on(table.companyId),
    check("hireuo_company_documents_size_valid", sql`${table.sizeBytes} > 0 AND ${table.sizeBytes} <= 5242880`),
    check("hireuo_company_documents_name_not_empty", sql`length(trim(${table.originalName})) > 0`),
    check("hireuo_company_documents_key_not_empty", sql`length(trim(${table.objectKey})) > 0`),
    check("hireuo_company_documents_mime_not_empty", sql`length(trim(${table.mimeType})) > 0`),
  ],
);
export const companyVerificationReviews = pgTable(
  "hireuo_company_verification_reviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyId: uuid("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    reviewerAccountId: uuid("reviewer_account_id").notNull().references(() => accounts.id),
    previousStatus: companyVerificationStatusEnum("previous_status"),
    newStatus: companyVerificationStatusEnum("new_status").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_company_verification_reviews_company_idx").on(table.companyId, table.createdAt),
  ],
);
export const companyEmailDomains = pgTable(
  "hireuo_company_email_domains",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyId: uuid("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    domain: text("domain").notNull(),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    verifiedBy: uuid("verified_by").references(() => accounts.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("hireuo_company_email_domains_company_domain_uidx").on(table.companyId, sql`lower(${table.domain})`),
    index("hireuo_company_email_domains_domain_idx").on(table.domain),
  ],
);
export const staffRoleEnum = pgEnum("hireuo_staff_role", [
  "super_admin",
  "admin",
  "moderator",
  "support",
]);
export const staffRoles = pgTable(
  "hireuo_staff_roles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
    role: staffRoleEnum("role").notNull(),
    assignedBy: uuid("assigned_by").references(() => accounts.id),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("hireuo_staff_roles_account_role_uidx").on(table.accountId, table.role).where(sql`${table.revokedAt} IS NULL`),
    index("hireuo_staff_roles_account_idx").on(table.accountId),
  ],
);
export const auditLogs = pgTable(
  "hireuo_audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorAccountId: uuid("actor_account_id").references(() => accounts.id),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    details: jsonb("details").$type<Record<string, unknown>>(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_audit_logs_actor_idx").on(table.actorAccountId, table.createdAt),
    index("hireuo_audit_logs_entity_idx").on(table.entityType, table.entityId),
    index("hireuo_audit_logs_created_idx").on(table.createdAt),
  ],
);
export const candidateVerificationStatusEnum = pgEnum("hireuo_candidate_verification_status", [
  "unverified",
  "pending",
  "verified",
  "rejected",
  "expired",
  "revoked",
]);
export const candidateVerifications = pgTable(
  "hireuo_candidate_verifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
    status: candidateVerificationStatusEnum("status").notNull().default("unverified"),
    documentId: uuid("document_id").references(() => candidateDocuments.id, { onDelete: "set null" }),
    reviewedBy: uuid("reviewed_by").references(() => accounts.id),
    reviewNote: text("review_note"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("hireuo_candidate_verifications_account_uidx").on(table.accountId),
    index("hireuo_candidate_verifications_status_idx").on(table.status),
  ],
);
export const notifications = pgTable(
  "hireuo_notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    message: text("message").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    actionUrl: text("action_url"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_notifications_account_created_idx").on(table.accountId, table.createdAt),
    index("hireuo_notifications_account_read_idx").on(table.accountId, table.readAt),
  ],
);
export const messages = pgTable(
  "hireuo_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    applicationId: uuid("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
    senderAccountId: uuid("sender_account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
    recipientAccountId: uuid("recipient_account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_messages_application_created_idx").on(table.applicationId, table.createdAt),
    index("hireuo_messages_recipient_created_idx").on(table.recipientAccountId, table.createdAt),
    index("hireuo_messages_sender_created_idx").on(table.senderAccountId, table.createdAt),
    check("hireuo_messages_body_not_blank", sql`length(trim(${table.body})) > 0`),
    check("hireuo_messages_distinct_participants", sql`${table.senderAccountId} <> ${table.recipientAccountId}`),
  ],
);
export const jobQuestionTypeEnum = pgEnum("hireuo_job_question_type", [
  "short_text",
  "long_text",
  "single_choice",
  "multiple_choice",
  "yes_no",
  "number",
  "url",
  "date",
  "file",
]);
export const jobQuestions = pgTable(
  "hireuo_job_questions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    questionType: jobQuestionTypeEnum("question_type").notNull(),
    options: jsonb("options").$type<{ id: string; label: string }[]>(),
    isRequired: boolean("is_required").notNull().default(false),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_job_questions_job_order_idx").on(table.jobId, table.displayOrder),
    unique("hireuo_job_questions_id_job_key").on(table.id, table.jobId),
    check("hireuo_job_questions_text_not_blank", sql`length(trim(${table.question})) > 0`),
    check("hireuo_job_questions_order_nonnegative", sql`${table.displayOrder} >= 0`),
  ],
);
export const applicationAnswers = pgTable(
  "hireuo_application_answers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    applicationId: uuid("application_id").notNull(),
    questionId: uuid("question_id").notNull(),
    jobId: uuid("job_id").notNull(),
    answer: text("answer").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.applicationId, table.jobId],
      foreignColumns: [applications.id, applications.jobId],
      name: "hireuo_application_answers_application_job_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.questionId, table.jobId],
      foreignColumns: [jobQuestions.id, jobQuestions.jobId],
      name: "hireuo_application_answers_question_job_fk",
    }).onDelete("cascade"),
    uniqueIndex("hireuo_application_answers_application_question_uidx").on(table.applicationId, table.questionId),
    index("hireuo_application_answers_question_idx").on(table.questionId),
    check("hireuo_application_answers_not_blank", sql`length(trim(${table.answer})) > 0`),
  ],
);
export const applicationNotes = pgTable(
  "hireuo_application_notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    applicationId: uuid("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
    authorAccountId: uuid("author_account_id").notNull().references(() => accounts.id),
    note: text("note").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_application_notes_application_created_idx").on(table.applicationId, table.createdAt),
    index("hireuo_application_notes_author_idx").on(table.authorAccountId),
    check("hireuo_application_notes_not_blank", sql`length(trim(${table.note})) > 0`),
  ],
);
export const jobStatusHistory = pgTable(
  "hireuo_job_status_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    previousStatus: jobStatusEnum("previous_status"),
    newStatus: jobStatusEnum("new_status").notNull(),
    changedBy: uuid("changed_by").references(() => accounts.id),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_job_status_history_job_created_idx").on(table.jobId, table.createdAt),
    index("hireuo_job_status_history_actor_idx").on(table.changedBy),
  ],
);
export const companyInvitations = pgTable(
  "hireuo_company_invitations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyId: uuid("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: membershipRoleEnum("role").notNull(),
    invitedBy: uuid("invited_by").notNull().references(() => accounts.id),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_company_invitations_company_idx").on(table.companyId),
    index("hireuo_company_invitations_email_idx").on(table.email),
    index("hireuo_company_invitations_expiry_idx").on(table.expiresAt),
    check("hireuo_company_invitations_email_valid", sql`${table.email} ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+[.][A-Z]{2,}$'`),
    check("hireuo_company_invitations_token_not_empty", sql`length(trim(${table.tokenHash})) > 0`),
    check("hireuo_company_invitations_cannot_assign_owner", sql`${table.role} <> 'owner'`),
  ],
);
export const jobCategories = pgTable(
  "hireuo_job_categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull().unique(),
    slug: text("slug").notNull().unique(),
    description: text("description"),
    isActive: boolean("is_active").notNull().default(true),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_job_categories_active_order_idx").on(table.isActive, table.displayOrder),
  ],
);
export const jobCategoryAssignments = pgTable(
  "hireuo_job_category_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").notNull().references(() => jobCategories.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("hireuo_job_category_assignments_job_category_uidx").on(table.jobId, table.categoryId),
    index("hireuo_job_category_assignments_category_idx").on(table.categoryId),
  ],
);

// Countries
export const countries = pgTable(
  "hireuo_countries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    code: text("code").notNull().unique(), // ISO 3166-1 alpha-2
    code3: text("code3").unique(), // ISO 3166-1 alpha-3
    currencyCode: text("currency_code").notNull(), // ISO 4217
    currencySymbol: text("currency_symbol").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_countries_active_order_idx").on(table.isActive, table.displayOrder),
  ],
);

// States/Provinces/Regions
export const states = pgTable(
  "hireuo_states",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    countryId: uuid("country_id").notNull().references(() => countries.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    code: text("code"), // ISO 3166-2 where applicable
    isActive: boolean("is_active").notNull().default(true),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("hireuo_states_country_slug_uidx").on(table.countryId, table.slug),
    index("hireuo_states_country_active_order_idx").on(table.countryId, table.isActive, table.displayOrder),
  ],
);

// Cities
export const cities = pgTable(
  "hireuo_cities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    stateId: uuid("state_id").references(() => states.id, { onDelete: "cascade" }),
    countryId: uuid("country_id").notNull().references(() => countries.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("hireuo_cities_state_slug_uidx").on(table.stateId, table.slug).where(sql`${table.stateId} IS NOT NULL`),
    uniqueIndex("hireuo_cities_country_slug_uidx").on(table.countryId, table.slug).where(sql`${table.stateId} IS NULL`),
    index("hireuo_cities_country_active_order_idx").on(table.countryId, table.isActive, table.displayOrder),
    index("hireuo_cities_state_active_order_idx").on(table.stateId, table.isActive, table.displayOrder),
  ],
);

// Industries
export const industries = pgTable(
  "hireuo_industries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull().unique(),
    slug: text("slug").notNull().unique(),
    description: text("description"),
    isActive: boolean("is_active").notNull().default(true),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_industries_active_order_idx").on(table.isActive, table.displayOrder),
  ],
);

// Professions (job titles/roles)
export const professions = pgTable(
  "hireuo_professions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    industryId: uuid("industry_id").references(() => industries.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description"),
    isActive: boolean("is_active").notNull().default(true),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_professions_industry_active_order_idx").on(table.industryId, table.isActive, table.displayOrder),
    index("hireuo_professions_active_order_idx").on(table.isActive, table.displayOrder),
  ],
);

// Skills
export const skills = pgTable(
  "hireuo_skills",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull().unique(),
    slug: text("slug").notNull().unique(),
    category: text("category"), // e.g., "programming", "design", "management"
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_skills_category_active_idx").on(table.category, table.isActive),
  ],
);

// Job Providers (Jobberman, etc.)
export const jobProviders = pgTable(
  "hireuo_job_providers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull().unique(),
    slug: text("slug").notNull().unique(),
    baseUrl: text("base_url"),
    apiEndpoint: text("api_endpoint"),
    authConfig: jsonb("auth_config").$type<Record<string, unknown>>(),
    isActive: boolean("is_active").notNull().default(true),
    syncFrequencyHours: integer("sync_frequency_hours").notNull().default(24),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_job_providers_active_idx").on(table.isActive),
  ],
);

// Job Provider Mappings (external job -> Hireuo job)
export const jobProviderMappings = pgTable(
  "hireuo_job_provider_mappings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    providerId: uuid("provider_id").notNull().references(() => jobProviders.id, { onDelete: "cascade" }),
    externalJobId: text("external_job_id").notNull(),
    externalJobUrl: text("external_job_url"),
    applicationUrl: text("application_url"),
    hireuoJobId: uuid("hireuo_job_id").references(() => jobs.id, { onDelete: "set null" }),
    rawPayload: jsonb("raw_payload").$type<Record<string, unknown>>(),
    syncStatus: text("sync_status").notNull().default("pending"), // pending, synced, failed, deleted
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("hireuo_job_provider_mappings_provider_external_uidx").on(table.providerId, table.externalJobId),
    index("hireuo_job_provider_mappings_hireuo_job_idx").on(table.hireuoJobId),
    index("hireuo_job_provider_mappings_sync_status_idx").on(table.syncStatus),
  ],
);

// Job Skills (many-to-many)
export const jobSkills = pgTable(
  "hireuo_job_skills",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    skillId: uuid("skill_id").notNull().references(() => skills.id, { onDelete: "cascade" }),
    isRequired: boolean("is_required").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("hireuo_job_skills_job_skill_uidx").on(table.jobId, table.skillId),
    index("hireuo_job_skills_skill_idx").on(table.skillId),
  ],
);

// Job Industry Assignments (many-to-many)
export const jobIndustryAssignments = pgTable(
  "hireuo_job_industry_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    industryId: uuid("industry_id").notNull().references(() => industries.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("hireuo_job_industry_assignments_job_industry_uidx").on(table.jobId, table.industryId),
    index("hireuo_job_industry_assignments_industry_idx").on(table.industryId),
  ],
);

// Job Profession Assignments (many-to-many)
export const jobProfessionAssignments = pgTable(
  "hireuo_job_profession_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    professionId: uuid("profession_id").notNull().references(() => professions.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("hireuo_job_profession_assignments_job_profession_uidx").on(table.jobId, table.professionId),
    index("hireuo_job_profession_assignments_profession_idx").on(table.professionId),
  ],
);











export const jobSubmissionStatusEnum = pgEnum("job_submission_status", [
  "pending",
  "under_review",
  "approved",
  "rejected",
  "published",
  "archived",
]);
export const jobSubmissionSourceEnum = pgEnum("job_submission_source", [
  "whatsapp",
  "email",
  "web_form",
  "api",
  "referral",
]);
export const submittedJobs = pgTable(
  "hireuo_submitted_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    source: jobSubmissionSourceEnum("source").notNull().default("web_form"),
    sourceReference: text("source_reference"), // WhatsApp message ID, email ID, etc.
    title: text("title").notNull(),
    companyName: text("company_name").notNull(),
    companyWebsite: text("company_website"),
    companyEmail: text("company_email"),
    companyPhone: text("company_phone"),
    description: text("description").notNull(),
    requirements: text("requirements"),
    responsibilities: text("responsibilities"),
    location: text("location"),
    countryId: uuid("country_id").references(() => countries.id, { onDelete: "set null" }),
    stateId: uuid("state_id").references(() => states.id, { onDelete: "set null" }),
    cityId: uuid("city_id").references(() => cities.id, { onDelete: "set null" }),
    employmentType: employmentTypeEnum("employment_type"),
    workplaceType: workplaceTypeEnum("workplace_type"),
    salaryMin: integer("salary_min"),
    salaryMax: integer("salary_max"),
    salaryCurrency: text("salary_currency"),
    experienceLevel: experienceLevelEnum("experience_level"),
    applicationUrl: text("application_url"),
    applicationEmail: text("application_email"),
    contactName: text("contact_name"),
    contactEmail: text("contact_email"),
    contactPhone: text("contact_phone"),
    submittedByAccountId: uuid("submitted_by_account_id").references(() => accounts.id, { onDelete: "set null" }),
    rawMessage: text("raw_message"), // Original WhatsApp message or submission content
    status: jobSubmissionStatusEnum("status").notNull().default("pending"),
    reviewedBy: uuid("reviewed_by").references(() => accounts.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: text("review_note"),
    publishedJobId: uuid("published_job_id").references(() => jobs.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_submitted_jobs_status_idx").on(table.status),
    index("hireuo_submitted_jobs_source_idx").on(table.source),
    index("hireuo_submitted_jobs_submitted_by_idx").on(table.submittedByAccountId),
    index("hireuo_submitted_jobs_reviewed_by_idx").on(table.reviewedBy),
    index("hireuo_submitted_jobs_created_idx").on(table.createdAt),
    index("hireuo_submitted_jobs_country_idx").on(table.countryId),
  ],
);
export const aiConversationKindEnum = pgEnum("hireuo_ai_conversation_kind", [
  "chat",
  "profile_extract",
  "profile_improve",
  "application_draft",
  "interview_prep",
  "job_description",
  "applicant_insights",
  "interview_questions",
]);
export const aiMessageRoleEnum = pgEnum("hireuo_ai_message_role", [
  "user",
  "assistant",
]);
export const aiConversations = pgTable(
  "hireuo_ai_conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
    kind: aiConversationKindEnum("kind").notNull().default("chat"),
    title: text("title"),
    jobId: uuid("job_id").references(() => jobs.id, { onDelete: "set null" }),
    applicationId: uuid("application_id").references(() => applications.id, { onDelete: "set null" }),
    context: jsonb("context").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_ai_conversations_account_updated_idx").on(table.accountId, table.updatedAt),
    index("hireuo_ai_conversations_job_idx").on(table.jobId),
    index("hireuo_ai_conversations_application_idx").on(table.applicationId),
  ],
);
export const aiMessages = pgTable(
  "hireuo_ai_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id").notNull().references(() => aiConversations.id, { onDelete: "cascade" }),
    role: aiMessageRoleEnum("role").notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_ai_messages_conversation_created_idx").on(table.conversationId, table.createdAt),
    check("hireuo_ai_messages_content_not_blank", sql`length(trim(${table.content})) > 0`),
  ],
);
export const aiUsageEvents = pgTable(
  "hireuo_ai_usage_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id").references(() => aiConversations.id, { onDelete: "set null" }),
    kind: aiConversationKindEnum("kind").notNull(),
    status: text("status").notNull().default("ok"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_ai_usage_events_account_created_idx").on(table.accountId, table.createdAt),
    check("hireuo_ai_usage_events_status_not_blank", sql`length(trim(${table.status})) > 0`),
  ],
);

export const interviewFormatEnum = pgEnum("hireuo_interview_format", ["video", "phone", "onsite"]);
export const interviewStatusEnum = pgEnum("hireuo_interview_status", ["scheduled", "completed", "cancelled"]);
export const interviews = pgTable(
  "hireuo_interviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    applicationId: uuid("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
    scheduledByAccountId: uuid("scheduled_by_account_id").notNull().references(() => accounts.id),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    durationMinutes: integer("duration_minutes").notNull().default(30),
    format: interviewFormatEnum("format").notNull().default("video"),
    location: text("location"),
    notes: text("notes"),
    status: interviewStatusEnum("status").notNull().default("scheduled"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_interviews_application_starts_idx").on(table.applicationId, table.startsAt),
    index("hireuo_interviews_status_starts_idx").on(table.status, table.startsAt),
    check("hireuo_interviews_duration_valid", sql`${table.durationMinutes} BETWEEN 10 AND 480`),
  ],
);

// Job-candidate compatibility scores (cached Xedrion AI assessments).
export const hireuoJobCompatibility = pgTable(
  "hireuo_job_compatibility",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    overallScore: integer("overall_score").notNull(),
    confidence: integer("confidence"), // 0-100, nullable
    matchedSkills: jsonb("matched_skills").$type<string[]>(),
    missingSkills: jsonb("missing_skills").$type<string[]>(),
    scoreBreakdown: jsonb("score_breakdown").$type<{
      skills: number | null;
      experience: number | null;
      education: number | null;
      location: number | null;
      salary: number | null;
    }>(),
    explanation: text("explanation"),
    schemaVersion: text("schema_version").notNull(),
    provider: text("provider"),
    model: text("model"),
    computedAt: timestamp("computed_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("hireuo_job_compatibility_account_job_uidx").on(
      table.accountId,
      table.jobId,
    ),
    index("hireuo_job_compatibility_job_idx").on(table.jobId),
    index("hireuo_job_compatibility_expires_at_idx").on(table.expiresAt),
    check("hireuo_job_compatibility_score_range", sql`${table.overallScore} BETWEEN 0 AND 100`),
    check("hireuo_job_compatibility_confidence_range", sql`${table.confidence} IS NULL OR ${table.confidence} BETWEEN 0 AND 100`),
  ],
);

/* ---------------------------------------------------------------
   Admin control panel and verification badges
   Statuses are text with a check, so adding one later needs no enum change.
   --------------------------------------------------------------- */

/** An account that may not sign in, or a job that may not be published again. */
export const adminHolds = pgTable(
  "hireuo_admin_holds",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entityType: text("entity_type").$type<"account" | "job">().notNull(),
    entityId: uuid("entity_id").notNull(),
    reason: text("reason").notNull(),
    placedBy: uuid("placed_by").references(() => accounts.id, { onDelete: "set null" }),
    placedAt: timestamp("placed_at", { withTimezone: true }).notNull().defaultNow(),
    liftedBy: uuid("lifted_by").references(() => accounts.id, { onDelete: "set null" }),
    liftedAt: timestamp("lifted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("hireuo_admin_holds_active_uidx").on(table.entityType, table.entityId).where(sql`${table.liftedAt} IS NULL`),
    check("hireuo_admin_holds_type_valid", sql`${table.entityType} IN ('account', 'job')`),
  ],
);

export const siteSettings = pgTable("hireuo_site_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<Record<string, unknown>>().notNull(),
  updatedBy: uuid("updated_by").references(() => accounts.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** One request for a badge. It belongs to a person (accountId) or a company (companyId). */
export const badgeApplications = pgTable(
  "hireuo_badge_applications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }),
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "cascade" }),
    route: text("route").$type<"invited" | "paid">().notNull(),
    status: text("status").$type<BadgeApplicationStatus>().notNull(),
    plan: text("plan").$type<BadgePlan>(),
    legalName: text("legal_name"),
    registrationNumber: text("registration_number"),
    address: text("address"),
    link: text("link"),
    contactEmail: text("contact_email"),
    statement: text("statement"),
    inviteMessage: text("invite_message"),
    invitedBy: uuid("invited_by").references(() => accounts.id, { onDelete: "set null" }),
    invitedAt: timestamp("invited_at", { withTimezone: true }),
    submittedBy: uuid("submitted_by").references(() => accounts.id, { onDelete: "set null" }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    reviewDueAt: timestamp("review_due_at", { withTimezone: true }),
    reviewedBy: uuid("reviewed_by").references(() => accounts.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: text("review_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_badge_applications_status_due_idx").on(table.status, table.reviewDueAt),
    uniqueIndex("hireuo_badge_applications_open_account_uidx").on(table.accountId).where(sql`${table.accountId} IS NOT NULL AND ${table.status} IN ('invited', 'awaiting_payment', 'submitted', 'information_requested')`),
    uniqueIndex("hireuo_badge_applications_open_company_uidx").on(table.companyId).where(sql`${table.companyId} IS NOT NULL AND ${table.status} IN ('invited', 'awaiting_payment', 'submitted', 'information_requested')`),
    check("hireuo_badge_applications_one_subject", sql`(${table.accountId} IS NULL) <> (${table.companyId} IS NULL)`),
    check("hireuo_badge_applications_route_valid", sql`${table.route} IN ('invited', 'paid')`),
    check("hireuo_badge_applications_status_valid", sql`${table.status} IN ('invited', 'awaiting_payment', 'submitted', 'information_requested', 'approved', 'rejected', 'withdrawn')`),
    check("hireuo_badge_applications_plan_valid", sql`${table.plan} IS NULL OR ${table.plan} IN ('monthly', 'quarterly', 'half_yearly', 'yearly')`),
  ],
);

export const badgeDocuments = pgTable(
  "hireuo_badge_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    applicationId: uuid("application_id").notNull().references(() => badgeApplications.id, { onDelete: "cascade" }),
    kind: text("kind").$type<BadgeDocumentKind>().notNull(),
    originalName: text("original_name").notNull(),
    objectKey: text("object_key").notNull().unique(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_badge_documents_application_idx").on(table.applicationId),
    check("hireuo_badge_documents_kind_valid", sql`${table.kind} IN ('id_front', 'id_back', 'business_certificate', 'supporting')`),
  ],
);

export const badges = pgTable(
  "hireuo_badges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }),
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "cascade" }),
    route: text("route").$type<"invited" | "paid" | "granted">().notNull(),
    plan: text("plan").$type<BadgePlan>(),
    applicationId: uuid("application_id").references(() => badgeApplications.id, { onDelete: "set null" }),
    grantedBy: uuid("granted_by").references(() => accounts.id, { onDelete: "set null" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull().defaultNow(),
    /** Empty for a badge that lasts until someone removes it. */
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    endedBy: uuid("ended_by").references(() => accounts.id, { onDelete: "set null" }),
    endedReason: text("ended_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("hireuo_badges_active_account_uidx").on(table.accountId).where(sql`${table.accountId} IS NOT NULL AND ${table.endedAt} IS NULL`),
    uniqueIndex("hireuo_badges_active_company_uidx").on(table.companyId).where(sql`${table.companyId} IS NOT NULL AND ${table.endedAt} IS NULL`),
    index("hireuo_badges_expiry_idx").on(table.expiresAt),
    check("hireuo_badges_one_subject", sql`(${table.accountId} IS NULL) <> (${table.companyId} IS NULL)`),
    check("hireuo_badges_route_valid", sql`${table.route} IN ('invited', 'paid', 'granted')`),
  ],
);

export const badgePayments = pgTable(
  "hireuo_badge_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    applicationId: uuid("application_id").references(() => badgeApplications.id, { onDelete: "set null" }),
    /** Set when the payment extends a badge instead of paying for a request. */
    badgeId: uuid("badge_id").references(() => badges.id, { onDelete: "set null" }),
    payerAccountId: uuid("payer_account_id").references(() => accounts.id, { onDelete: "set null" }),
    provider: text("provider").$type<"paystack" | "manual">().notNull(),
    reference: text("reference").notNull().unique(),
    plan: text("plan").$type<BadgePlan>().notNull(),
    /** In the smallest unit of the currency, such as kobo. */
    amount: integer("amount").notNull(),
    currency: text("currency").notNull(),
    status: text("status").$type<"pending" | "paid" | "failed" | "refund_due" | "refunded">().notNull().default("pending"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    recordedBy: uuid("recorded_by").references(() => accounts.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_badge_payments_application_idx").on(table.applicationId),
    index("hireuo_badge_payments_status_idx").on(table.status, table.createdAt),
    check("hireuo_badge_payments_amount_positive", sql`${table.amount} > 0`),
    check("hireuo_badge_payments_status_valid", sql`${table.status} IN ('pending', 'paid', 'failed', 'refund_due', 'refunded')`),
  ],
);

export type BadgePlan = "monthly" | "quarterly" | "half_yearly" | "yearly";
export type BadgeApplicationStatus =
  | "invited"
  | "awaiting_payment"
  | "submitted"
  | "information_requested"
  | "approved"
  | "rejected"
  | "withdrawn";
export type BadgeDocumentKind = "id_front" | "id_back" | "business_certificate" | "supporting";

// Applying on Hireuo. Everything here arrives with migration 0017.

/** What an employer asks for on one job, and where its applications go. A job without a row uses the defaults. */
export const jobApplicationSettings = pgTable(
  "hireuo_job_application_settings",
  {
    jobId: uuid("job_id").primaryKey().references(() => jobs.id, { onDelete: "cascade" }),
    resumeRule: text("resume_rule").$type<DocumentRule>().notNull().default("required"),
    coverLetterRule: text("cover_letter_rule").$type<DocumentRule>().notNull().default("optional"),
    documents: jsonb("documents").$type<RequestedDocument[]>().notNull().default([]),
    /** Set by staff for an employer who takes applications by email. */
    applicationEmail: text("application_email"),
    /** The job's own number in the employer's recruitment system. */
    externalPostingId: text("external_posting_id"),
    updatedBy: uuid("updated_by").references(() => accounts.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("hireuo_job_application_settings_resume_valid", sql`${table.resumeRule} IN ('off', 'optional', 'required')`),
    check("hireuo_job_application_settings_cover_valid", sql`${table.coverLetterRule} IN ('off', 'optional', 'required')`),
  ],
);
/** An employer's own recruitment system, which applications are sent on to. */
export const employerIntegrations = pgTable(
  "hireuo_employer_integrations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyId: uuid("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    provider: text("provider").$type<IntegrationProvider>().notNull(),
    /** The employer's name in the system's web addresses: a Greenhouse board or a Lever site. */
    board: text("board"),
    region: text("region").$type<"global" | "eu">().notNull().default("global"),
    endpointUrl: text("endpoint_url"),
    secretEncrypted: text("secret_encrypted").notNull(),
    /** Whether staff confirmed the company owns the board, so imported jobs from it can use this connection. */
    importedJobs: text("imported_jobs").$type<"not_requested" | "requested" | "approved" | "rejected">().notNull().default("not_requested"),
    reviewedBy: uuid("reviewed_by").references(() => accounts.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    lastDeliveredAt: timestamp("last_delivered_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdBy: uuid("created_by").references(() => accounts.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // One system for each company, so an application never goes to two places.
    uniqueIndex("hireuo_employer_integrations_company_uidx").on(table.companyId),
    uniqueIndex("hireuo_employer_integrations_board_uidx").on(table.provider, table.region, sql`lower(${table.board})`).where(sql`${table.importedJobs} = 'approved'`),
    check("hireuo_employer_integrations_provider_valid", sql`${table.provider} IN ('greenhouse', 'lever', 'webhook')`),
    check("hireuo_employer_integrations_region_valid", sql`${table.region} IN ('global', 'eu')`),
    check("hireuo_employer_integrations_imported_valid", sql`${table.importedJobs} IN ('not_requested', 'requested', 'approved', 'rejected')`),
    check("hireuo_employer_integrations_target_present", sql`(${table.provider} = 'webhook' AND ${table.endpointUrl} IS NOT NULL) OR (${table.provider} <> 'webhook' AND ${table.board} IS NOT NULL)`),
  ],
);
/** What the applicant filled in, kept as it was sent even if their profile or the job's questions change later. */
export const applicationSubmissions = pgTable(
  "hireuo_application_submissions",
  {
    applicationId: uuid("application_id").primaryKey().references(() => applications.id, { onDelete: "cascade" }),
    reference: text("reference").notNull().unique(),
    fullName: text("full_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    location: text("location"),
    linkedinUrl: text("linkedin_url"),
    portfolioUrl: text("portfolio_url"),
    answers: jsonb("answers").$type<SubmittedAnswer[]>().notNull().default([]),
    consents: jsonb("consents").$type<string[]>().notNull().default([]),
    employerName: text("employer_name").notNull(),
    consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
    confirmationEmail: text("confirmation_email").$type<"pending" | "sent" | "failed" | "off">().notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_application_submissions_confirmation_idx").on(table.createdAt).where(sql`${table.confirmationEmail} = 'pending'`),
    check("hireuo_application_submissions_confirmation_valid", sql`${table.confirmationEmail} IN ('pending', 'sent', 'failed', 'off')`),
  ],
);
/** The exact files sent with an application. */
export const applicationDocuments = pgTable(
  "hireuo_application_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    applicationId: uuid("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
    documentId: uuid("document_id").notNull().references(() => candidateDocuments.id),
    purpose: text("purpose").$type<DocumentPurpose>().notNull(),
    label: text("label").notNull(),
    questionKey: text("question_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_application_documents_application_idx").on(table.applicationId),
    index("hireuo_application_documents_document_idx").on(table.documentId),
    check("hireuo_application_documents_purpose_valid", sql`${table.purpose} IN ('resume', 'cover_letter', 'requested', 'answer')`),
  ],
);
/** Sending an application on to the employer, with its retries. Jobs handled only on Hireuo have no row. */
export const applicationDeliveries = pgTable(
  "hireuo_application_deliveries",
  {
    applicationId: uuid("application_id").primaryKey().references(() => applications.id, { onDelete: "cascade" }),
    channel: text("channel").$type<DeliveryChannel>().notNull(),
    integrationId: uuid("integration_id").references(() => employerIntegrations.id, { onDelete: "set null" }),
    target: jsonb("target").$type<DeliveryTarget>().notNull(),
    status: text("status").$type<DeliveryStatus>().notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    externalId: text("external_id"),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hireuo_application_deliveries_due_idx").on(table.nextAttemptAt).where(sql`${table.status} IN ('pending', 'sending')`),
    index("hireuo_application_deliveries_status_idx").on(table.status, table.updatedAt),
    check("hireuo_application_deliveries_channel_valid", sql`${table.channel} IN ('greenhouse', 'lever', 'webhook', 'email')`),
    check("hireuo_application_deliveries_status_valid", sql`${table.status} IN ('pending', 'sending', 'delivered', 'failed')`),
  ],
);

export type DocumentRule = "off" | "optional" | "required";
export type RequestedDocument = { id: string; label: string; required: boolean };
export type IntegrationProvider = "greenhouse" | "lever" | "webhook";
export type DocumentPurpose = "resume" | "cover_letter" | "requested" | "answer";
export type DeliveryChannel = IntegrationProvider | "email";
export type DeliveryStatus = "pending" | "sending" | "delivered" | "failed";
/**
 * Where one application goes. Never holds a key or password. `only` means the employer has no
 * workspace on Hireuo, so this delivery is the one way they get it.
 */
export type DeliveryTarget = { only?: boolean; board?: string; region?: "global" | "eu"; postingId?: string; email?: string };
/** One answer. `values` are what the employer's system expects, `text` is what a person reads. */
export type SubmittedAnswer = { key: string; question: string; type: string; values: string[]; text: string };
