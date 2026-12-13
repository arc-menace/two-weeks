CREATE TABLE `user_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`firstName` text,
	`lastName` text,
	`email` text,
	`phone` text,
	`location` text,
	`homeAddress` text,
	`links` text DEFAULT '[]' NOT NULL,
	`journalNotes` text,
	`acceptedTosTimeStamp` text,
	`onboardingCompletedAt` text,
	`ghostedAfterDays` integer DEFAULT 30,
	`applicationGoalCount` integer DEFAULT 10,
	`applicationGoalPeriod` text DEFAULT 'day' NOT NULL,
	`targetAnnualPay` integer,
	`currency` text,
	`autoCompleteStatuses` integer DEFAULT true NOT NULL,
	`saveEditsWithoutAsking` integer DEFAULT false NOT NULL,
	`exportLicensedFonts` integer DEFAULT false NOT NULL,
	`hiddenProfileLinks` text DEFAULT '[]' NOT NULL,
	`calendarTarget` text DEFAULT 'ics' NOT NULL,
	`calendarCustomLink` text,
	`resumeValidation` text DEFAULT '{}' NOT NULL,
	`aiPrompts` text DEFAULT '{}' NOT NULL,
	CONSTRAINT "user_table_singleton" CHECK("id" = 'singleton'),
	CONSTRAINT "user_applicationGoalPeriod" CHECK("applicationGoalPeriod" in ('day', 'week', 'month')),
	CONSTRAINT "user_calendarTarget" CHECK("calendarTarget" in ('ics', 'google', 'outlook', 'office365', 'custom')),
	CONSTRAINT "user_links" CHECK(json_valid("links")),
	CONSTRAINT "user_hiddenProfileLinks" CHECK(json_valid("hiddenProfileLinks")),
	CONSTRAINT "user_resumeValidation" CHECK(json_valid("resumeValidation")),
	CONSTRAINT "user_aiPrompts" CHECK(json_valid("aiPrompts"))
);
--> statement-breakpoint
CREATE TABLE `deviceSettings_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`telemetryEnabled` integer DEFAULT false NOT NULL,
	`updateChecksEnabled` integer DEFAULT true NOT NULL,
	`aiFeaturesEnabled` integer DEFAULT false NOT NULL,
	`aiWebSearchEnabled` integer DEFAULT false NOT NULL,
	`aiProvider` text DEFAULT 'claude' NOT NULL,
	`aiModel` text,
	`aiEffort` text DEFAULT 'low' NOT NULL,
	`listingAiModel` text,
	`researchAiModel` text,
	`researchAiEffort` text DEFAULT 'low' NOT NULL,
	`interviewAiModel` text,
	`interviewAiEffort` text DEFAULT 'low' NOT NULL,
	`resumeAiModel` text,
	`resumeAiEffort` text DEFAULT 'medium' NOT NULL,
	`resumeAiReview` integer DEFAULT true NOT NULL,
	`localAiUrl` text,
	`localAiContextTokens` integer DEFAULT 32768 NOT NULL,
	`localAiStallMinutes` integer DEFAULT 3 NOT NULL,
	`theme` text,
	`activeJobSearchId` text,
	`keyboardShortcuts` text DEFAULT '{}' NOT NULL,
	`resumeFolder` text,
	`otherResumeFolders` text DEFAULT '[]' NOT NULL,
	CONSTRAINT `fk_deviceSettings_table_activeJobSearchId_jobSearch_table_id_fk` FOREIGN KEY (`activeJobSearchId`) REFERENCES `jobSearch_table`(`id`),
	CONSTRAINT "deviceSettings_table_singleton" CHECK("id" = 'singleton'),
	CONSTRAINT "deviceSettings_aiEffort" CHECK("aiEffort" in ('low', 'medium', 'high', 'max')),
	CONSTRAINT "deviceSettings_researchAiEffort" CHECK("researchAiEffort" in ('low', 'medium', 'high', 'max')),
	CONSTRAINT "deviceSettings_interviewAiEffort" CHECK("interviewAiEffort" in ('low', 'medium', 'high', 'max')),
	CONSTRAINT "deviceSettings_resumeAiEffort" CHECK("resumeAiEffort" in ('low', 'medium', 'high', 'max')),
	CONSTRAINT "deviceSettings_localAiContextTokens" CHECK("localAiContextTokens" between 32768 and 1048576 and "localAiContextTokens" % 1024 = 0),
	CONSTRAINT "deviceSettings_localAiStallMinutes" CHECK("localAiStallMinutes" between 1 and 30),
	CONSTRAINT "deviceSettings_theme" CHECK("theme" is null or "theme" in ('light', 'dark')),
	CONSTRAINT "deviceSettings_keyboardShortcuts" CHECK(json_valid("keyboardShortcuts")),
	CONSTRAINT "deviceSettings_otherResumeFolders" CHECK(json_valid("otherResumeFolders"))
);
--> statement-breakpoint
CREATE TABLE `company_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`name` text NOT NULL,
	`url` text,
	`description` text,
	`reviewsUrl` text,
	`reviewsRating` integer,
	`reviewsCheckedAt` text,
	`logoFileName` text,
	`logoSource` text,
	`logoFetchedAt` text,
	`logoLookupFailed` integer DEFAULT false NOT NULL,
	`logoLookupBlocked` integer DEFAULT false NOT NULL,
	`profile` text,
	`profileFetchedAt` text,
	`research` text,
	`researchedAt` text,
	`deletion` text,
	CONSTRAINT "company_logoSource" CHECK("logoSource" is null or "logoSource" in ('site', 'user')),
	CONSTRAINT "company_reviewsRating" CHECK("reviewsRating" between 10 and 50),
	CONSTRAINT "company_profile" CHECK("profile" is null or json_valid("profile")),
	CONSTRAINT "company_research" CHECK("research" is null or json_valid("research")),
	CONSTRAINT "company_deletion" CHECK("deletion" is null or json_valid("deletion"))
);
--> statement-breakpoint
CREATE TABLE `companyLocation_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`companyId` text NOT NULL,
	`label` text,
	`address` text NOT NULL,
	`commuteMinutes` integer,
	`commuteMiles` integer,
	CONSTRAINT `fk_companyLocation_table_companyId_company_table_id_fk` FOREIGN KEY (`companyId`) REFERENCES `company_table`(`id`),
	CONSTRAINT "companyLocation_commuteMinutes" CHECK("commuteMinutes" between 0 and 600),
	CONSTRAINT "companyLocation_commuteMiles" CHECK("commuteMiles" between 0 and 1000)
);
--> statement-breakpoint
CREATE TABLE `jobListing_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`jobTitle` text NOT NULL,
	`companyId` text,
	`hirerId` text,
	`description` text,
	`jobListingUrl` text,
	`datePosted` text,
	`employmentType` text,
	`engagementType` text,
	`contractLengthMonths` integer,
	`workplaceType` text,
	`onsiteDaysPerWeek` integer,
	`location` text,
	`companyLocationId` text,
	`travelPercent` integer,
	`seniority` text,
	`skills` text DEFAULT '[]' NOT NULL,
	`compensationId` text,
	CONSTRAINT `fk_jobListing_table_companyId_company_table_id_fk` FOREIGN KEY (`companyId`) REFERENCES `company_table`(`id`),
	CONSTRAINT `fk_jobListing_table_hirerId_company_table_id_fk` FOREIGN KEY (`hirerId`) REFERENCES `company_table`(`id`),
	CONSTRAINT `fk_jobListing_table_companyLocationId_companyLocation_table_id_fk` FOREIGN KEY (`companyLocationId`) REFERENCES `companyLocation_table`(`id`),
	CONSTRAINT `fk_jobListing_table_compensationId_compensation_table_id_fk` FOREIGN KEY (`compensationId`) REFERENCES `compensation_table`(`id`),
	CONSTRAINT "jobListing_skills" CHECK(json_valid("skills"))
);
--> statement-breakpoint
CREATE TABLE `jobSearch_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`name` text DEFAULT 'Job search' NOT NULL,
	`icon` text,
	`startDate` text,
	`endDate` text
);
--> statement-breakpoint
CREATE TABLE `applicationTracker_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`jobSearchId` text NOT NULL,
	`jobListingId` text NOT NULL,
	`folderId` text,
	`favorite` integer DEFAULT false NOT NULL,
	`notes` text,
	`celebratedAt` text,
	CONSTRAINT `fk_applicationTracker_table_jobSearchId_jobSearch_table_id_fk` FOREIGN KEY (`jobSearchId`) REFERENCES `jobSearch_table`(`id`),
	CONSTRAINT `fk_applicationTracker_table_jobListingId_jobListing_table_id_fk` FOREIGN KEY (`jobListingId`) REFERENCES `jobListing_table`(`id`),
	CONSTRAINT `fk_applicationTracker_table_folderId_navigatorFolder_table_id_fk` FOREIGN KEY (`folderId`) REFERENCES `navigatorFolder_table`(`id`)
);
--> statement-breakpoint
CREATE TABLE `applicationTrackerStatus_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`status` text NOT NULL,
	`title` text,
	`eventDate` text,
	`eventHasTime` integer DEFAULT false NOT NULL,
	`eventDateSetAt` text,
	`durationMinutes` integer,
	`location` text,
	`contactMethod` text,
	`position` text DEFAULT 'a0' NOT NULL,
	`completed` integer,
	`icon` text,
	`color` text,
	`kind` text,
	`applicationTrackerId` text NOT NULL,
	`compensationId` text,
	`compensationFromCompany` integer DEFAULT true NOT NULL,
	CONSTRAINT `fk_applicationTrackerStatus_table_applicationTrackerId_applicationTracker_table_id_fk` FOREIGN KEY (`applicationTrackerId`) REFERENCES `applicationTracker_table`(`id`),
	CONSTRAINT `fk_applicationTrackerStatus_table_compensationId_compensation_table_id_fk` FOREIGN KEY (`compensationId`) REFERENCES `compensation_table`(`id`),
	CONSTRAINT "applicationTrackerStatus_payKind" CHECK("compensationId" is null or ("kind" is not null and "kind" in ('offer', 'counter', 'accepted'))),
	CONSTRAINT "applicationTrackerStatus_kind" CHECK("kind" is null or "kind" in ('saved', 'applied', 'interview', 'offer', 'counter', 'followUp', 'accepted', 'rejected', 'withdrawn', 'ghosted')),
	CONSTRAINT "applicationTrackerStatus_contactMethod" CHECK("contactMethod" in ('inPerson', 'phone', 'email', 'mail', 'online'))
);
--> statement-breakpoint
CREATE TABLE `applicationStatusOption_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`status` text NOT NULL,
	`icon` text,
	`color` text,
	`kind` text,
	`sortOrder` text DEFAULT 'a0' NOT NULL,
	CONSTRAINT "applicationStatusOption_kind" CHECK("kind" is null or "kind" in ('saved', 'applied', 'interview', 'offer', 'counter', 'followUp', 'accepted', 'rejected', 'withdrawn', 'ghosted'))
);
--> statement-breakpoint
CREATE TABLE `compensation_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`currency` text,
	`hoursPerWeek` integer,
	`notes` text,
	`annualOverrideMin` integer,
	`annualOverrideMax` integer,
	`estimatedAnnualMin` integer,
	`estimatedAnnualMax` integer,
	`removedFrom` text,
	CONSTRAINT "compensation_removedFrom" CHECK("removedFrom" is null or json_valid("removedFrom"))
);
--> statement-breakpoint
CREATE TABLE `compensationItem_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`compensationId` text NOT NULL,
	`category` text NOT NULL,
	`kind` text NOT NULL,
	`label` text,
	`amountMin` integer,
	`amountMax` integer,
	`period` text,
	`percentMin` integer,
	`percentMax` integer,
	`percentOf` text,
	`quantity` integer,
	`quantityUnit` text,
	`isGuaranteed` integer DEFAULT true NOT NULL,
	`details` text,
	`notes` text,
	`sortOrder` text DEFAULT 'a0' NOT NULL,
	CONSTRAINT `fk_compensationItem_table_compensationId_compensation_table_id_fk` FOREIGN KEY (`compensationId`) REFERENCES `compensation_table`(`id`),
	CONSTRAINT "compensationItem_category" CHECK("category" in ('pay', 'benefit')),
	CONSTRAINT "compensationItem_details" CHECK("details" is null or json_valid("details"))
);
--> statement-breakpoint
CREATE TABLE `workExperience_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`companyId` text,
	`title` text NOT NULL,
	`description` text,
	`startMonth` text,
	`endMonth` text,
	CONSTRAINT `fk_workExperience_table_companyId_company_table_id_fk` FOREIGN KEY (`companyId`) REFERENCES `company_table`(`id`)
);
--> statement-breakpoint
CREATE TABLE `journalEntry_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`workExperienceId` text,
	`type` text NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`startMonth` text,
	`endMonth` text,
	`keyMetrics` text DEFAULT '[]' NOT NULL,
	`position` text DEFAULT 'a0' NOT NULL,
	CONSTRAINT `fk_journalEntry_table_workExperienceId_workExperience_table_id_fk` FOREIGN KEY (`workExperienceId`) REFERENCES `workExperience_table`(`id`),
	CONSTRAINT "journalEntry_keyMetrics" CHECK(json_valid("keyMetrics"))
);
--> statement-breakpoint
CREATE TABLE `journalTag_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`workExperienceId` text,
	`journalEntryId` text,
	`educationId` text,
	`certificationId` text,
	`awardId` text,
	`name` text NOT NULL,
	`sortOrder` text DEFAULT 'a0' NOT NULL,
	CONSTRAINT `fk_journalTag_table_workExperienceId_workExperience_table_id_fk` FOREIGN KEY (`workExperienceId`) REFERENCES `workExperience_table`(`id`),
	CONSTRAINT `fk_journalTag_table_journalEntryId_journalEntry_table_id_fk` FOREIGN KEY (`journalEntryId`) REFERENCES `journalEntry_table`(`id`),
	CONSTRAINT `fk_journalTag_table_educationId_education_table_id_fk` FOREIGN KEY (`educationId`) REFERENCES `education_table`(`id`),
	CONSTRAINT `fk_journalTag_table_certificationId_certification_table_id_fk` FOREIGN KEY (`certificationId`) REFERENCES `certification_table`(`id`),
	CONSTRAINT `fk_journalTag_table_awardId_award_table_id_fk` FOREIGN KEY (`awardId`) REFERENCES `award_table`(`id`),
	CONSTRAINT "journalTag_one_owner" CHECK(("workExperienceId" is not null) + ("journalEntryId" is not null) + ("educationId" is not null) + ("certificationId" is not null) + ("awardId" is not null) = 1)
);
--> statement-breakpoint
CREATE TABLE `contact_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`firstName` text NOT NULL,
	`lastName` text,
	`email` text,
	`phone` text,
	`profileUrl` text,
	`notes` text,
	`jobTitle` text,
	`companyId` text,
	`preferredContactMethod` text,
	`agreedToBeReference` integer DEFAULT false NOT NULL,
	`photoFileName` text,
	CONSTRAINT `fk_contact_table_companyId_company_table_id_fk` FOREIGN KEY (`companyId`) REFERENCES `company_table`(`id`)
);
--> statement-breakpoint
CREATE TABLE `workExperienceReference_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`workExperienceId` text NOT NULL,
	`contactId` text NOT NULL,
	`relationship` text,
	CONSTRAINT `fk_workExperienceReference_table_workExperienceId_workExperience_table_id_fk` FOREIGN KEY (`workExperienceId`) REFERENCES `workExperience_table`(`id`),
	CONSTRAINT `fk_workExperienceReference_table_contactId_contact_table_id_fk` FOREIGN KEY (`contactId`) REFERENCES `contact_table`(`id`)
);
--> statement-breakpoint
CREATE TABLE `applicationProCon_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`applicationTrackerId` text NOT NULL,
	`side` text NOT NULL,
	`title` text NOT NULL,
	`notes` text,
	`weight` integer NOT NULL,
	CONSTRAINT `fk_applicationProCon_table_applicationTrackerId_applicationTracker_table_id_fk` FOREIGN KEY (`applicationTrackerId`) REFERENCES `applicationTracker_table`(`id`),
	CONSTRAINT "applicationProCon_side" CHECK("side" in ('pro', 'con')),
	CONSTRAINT "applicationProCon_weight" CHECK("weight" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE `applicationQuestion_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`applicationTrackerId` text NOT NULL,
	`question` text NOT NULL,
	`answer` text DEFAULT '' NOT NULL,
	`characterLimit` integer,
	`blockOverLimit` integer DEFAULT false NOT NULL,
	CONSTRAINT `fk_applicationQuestion_table_applicationTrackerId_applicationTracker_table_id_fk` FOREIGN KEY (`applicationTrackerId`) REFERENCES `applicationTracker_table`(`id`),
	CONSTRAINT "applicationQuestion_characterLimit" CHECK("characterLimit" is null or ("characterLimit" between 1 and 50000 and "characterLimit" = cast("characterLimit" as integer)))
);
--> statement-breakpoint
CREATE TABLE `applicationDocument_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`applicationTrackerId` text NOT NULL,
	`kind` text NOT NULL,
	`fileName` text,
	`fileHash` text,
	`documentId` text,
	`sentAt` text,
	`sentCommit` text,
	`sentPath` text,
	`sentFolder` text,
	CONSTRAINT `fk_applicationDocument_table_applicationTrackerId_applicationTracker_table_id_fk` FOREIGN KEY (`applicationTrackerId`) REFERENCES `applicationTracker_table`(`id`),
	CONSTRAINT "applicationDocument_kind" CHECK("kind" in ('resume', 'cover-letter')),
	CONSTRAINT "applicationDocument_target" CHECK(("fileName" is null) <> ("documentId" is null)),
	CONSTRAINT "applicationDocument_file_hash" CHECK(("fileName" is null) = ("fileHash" is null))
);
--> statement-breakpoint
CREATE TABLE `applicationContact_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`applicationTrackerId` text NOT NULL,
	`contactId` text NOT NULL,
	`role` text,
	CONSTRAINT `fk_applicationContact_table_applicationTrackerId_applicationTracker_table_id_fk` FOREIGN KEY (`applicationTrackerId`) REFERENCES `applicationTracker_table`(`id`),
	CONSTRAINT `fk_applicationContact_table_contactId_contact_table_id_fk` FOREIGN KEY (`contactId`) REFERENCES `contact_table`(`id`)
);
--> statement-breakpoint
CREATE TABLE `proConRule_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`side` text NOT NULL,
	`title` text,
	`weight` integer NOT NULL,
	`condition` text NOT NULL,
	CONSTRAINT "proConRule_side" CHECK("side" in ('pro', 'con')),
	CONSTRAINT "proConRule_weight" CHECK("weight" between 1 and 5),
	CONSTRAINT "proConRule_condition" CHECK(json_valid("condition"))
);
--> statement-breakpoint
CREATE TABLE `skill_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`name` text NOT NULL,
	`yearsOfExperience` integer,
	`note` text,
	CONSTRAINT "skill_yearsOfExperience" CHECK("yearsOfExperience" between 0 and 50)
);
--> statement-breakpoint
CREATE TABLE `education_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`school` text NOT NULL,
	`degree` text,
	`fieldOfStudy` text,
	`gpa` text,
	`description` text,
	`startMonth` text,
	`endMonth` text,
	`graduated` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE `certification_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`name` text NOT NULL,
	`issuer` text,
	`credentialId` text,
	`url` text,
	`description` text,
	`issuedMonth` text,
	`expiresMonth` text
);
--> statement-breakpoint
CREATE TABLE `award_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`workExperienceId` text,
	`name` text NOT NULL,
	`issuer` text,
	`description` text,
	`receivedMonth` text,
	CONSTRAINT `fk_award_table_workExperienceId_workExperience_table_id_fk` FOREIGN KEY (`workExperienceId`) REFERENCES `workExperience_table`(`id`)
);
--> statement-breakpoint
CREATE TABLE `navigatorFolder_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`section` text NOT NULL,
	`jobSearchId` text,
	`parentId` text,
	`name` text NOT NULL,
	`color` text,
	`documents` text DEFAULT '[]' NOT NULL,
	CONSTRAINT `fk_navigatorFolder_table_jobSearchId_jobSearch_table_id_fk` FOREIGN KEY (`jobSearchId`) REFERENCES `jobSearch_table`(`id`),
	CONSTRAINT `fk_navigatorFolder_table_parentId_navigatorFolder_table_id_fk` FOREIGN KEY (`parentId`) REFERENCES `navigatorFolder_table`(`id`),
	CONSTRAINT "navigatorFolder_section" CHECK("section" in ('applications', 'other')),
	CONSTRAINT "navigatorFolder_jobSearchId" CHECK(("section" = 'applications') = ("jobSearchId" is not null)),
	CONSTRAINT "navigatorFolder_name" CHECK(length("name") between 1 and 100),
	CONSTRAINT "navigatorFolder_documents" CHECK(json_valid("documents")),
	CONSTRAINT "navigatorFolder_color" CHECK("color" is null or (length("color") = 7 and "color" glob '#[0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F]'))
);
--> statement-breakpoint
CREATE TABLE `jobSearchActivity_table` (
	`id` text PRIMARY KEY,
	`objectCreated` text NOT NULL,
	`objectUpdated` text,
	`version` text DEFAULT '' NOT NULL,
	`objectDeleted` text,
	`jobSearchId` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`eventDate` text NOT NULL,
	`location` text,
	`contact` text,
	`contactMethod` text,
	`notes` text,
	CONSTRAINT `fk_jobSearchActivity_table_jobSearchId_jobSearch_table_id_fk` FOREIGN KEY (`jobSearchId`) REFERENCES `jobSearch_table`(`id`),
	CONSTRAINT "jobSearchActivity_kind" CHECK("kind" in ('jobBoard', 'jobFair', 'networking', 'referral', 'workshop', 'reemploymentService', 'skillsDevelopment', 'other')),
	CONSTRAINT "jobSearchActivity_contactMethod" CHECK("contactMethod" in ('inPerson', 'phone', 'email', 'mail', 'online'))
);
--> statement-breakpoint
CREATE INDEX `deviceSettings_activeJobSearchId_idx` ON `deviceSettings_table` (`activeJobSearchId`);--> statement-breakpoint
CREATE INDEX `companyLocation_companyId_idx` ON `companyLocation_table` (`companyId`);--> statement-breakpoint
CREATE INDEX `jobListing_companyId_idx` ON `jobListing_table` (`companyId`);--> statement-breakpoint
CREATE INDEX `jobListing_hirerId_idx` ON `jobListing_table` (`hirerId`);--> statement-breakpoint
CREATE INDEX `jobListing_companyLocationId_idx` ON `jobListing_table` (`companyLocationId`);--> statement-breakpoint
CREATE INDEX `jobListing_compensationId_idx` ON `jobListing_table` (`compensationId`);--> statement-breakpoint
CREATE UNIQUE INDEX `jobListing_compensationId_unq` ON `jobListing_table` (`compensationId`) WHERE "jobListing_table"."compensationId" is not null and "jobListing_table"."objectDeleted" is null;--> statement-breakpoint
CREATE INDEX `applicationTracker_jobSearchId_idx` ON `applicationTracker_table` (`jobSearchId`);--> statement-breakpoint
CREATE INDEX `applicationTracker_folderId_idx` ON `applicationTracker_table` (`folderId`);--> statement-breakpoint
CREATE INDEX `applicationTracker_jobListingId_idx` ON `applicationTracker_table` (`jobListingId`);--> statement-breakpoint
CREATE UNIQUE INDEX `applicationTracker_jobListingId_unq` ON `applicationTracker_table` (`jobListingId`) WHERE "applicationTracker_table"."objectDeleted" is null;--> statement-breakpoint
CREATE INDEX `applicationTrackerStatus_applicationTrackerId_idx` ON `applicationTrackerStatus_table` (`applicationTrackerId`);--> statement-breakpoint
CREATE INDEX `applicationTrackerStatus_compensationId_idx` ON `applicationTrackerStatus_table` (`compensationId`);--> statement-breakpoint
CREATE UNIQUE INDEX `applicationTrackerStatus_compensationId_unq` ON `applicationTrackerStatus_table` (`compensationId`) WHERE "applicationTrackerStatus_table"."compensationId" is not null and "applicationTrackerStatus_table"."objectDeleted" is null;--> statement-breakpoint
CREATE INDEX `compensationItem_compensationId_idx` ON `compensationItem_table` (`compensationId`);--> statement-breakpoint
CREATE INDEX `workExperience_companyId_idx` ON `workExperience_table` (`companyId`);--> statement-breakpoint
CREATE INDEX `journalEntry_workExperienceId_idx` ON `journalEntry_table` (`workExperienceId`);--> statement-breakpoint
CREATE INDEX `journalTag_workExperienceId_idx` ON `journalTag_table` (`workExperienceId`);--> statement-breakpoint
CREATE INDEX `journalTag_journalEntryId_idx` ON `journalTag_table` (`journalEntryId`);--> statement-breakpoint
CREATE INDEX `journalTag_educationId_idx` ON `journalTag_table` (`educationId`);--> statement-breakpoint
CREATE INDEX `journalTag_certificationId_idx` ON `journalTag_table` (`certificationId`);--> statement-breakpoint
CREATE INDEX `journalTag_awardId_idx` ON `journalTag_table` (`awardId`);--> statement-breakpoint
CREATE UNIQUE INDEX `journalTag_owner_name_unq` ON `journalTag_table` (coalesce("workExperienceId", "journalEntryId", "educationId", "certificationId", "awardId"),lower("name")) WHERE "journalTag_table"."objectDeleted" is null;--> statement-breakpoint
CREATE INDEX `contact_companyId_idx` ON `contact_table` (`companyId`);--> statement-breakpoint
CREATE INDEX `workExperienceReference_workExperienceId_idx` ON `workExperienceReference_table` (`workExperienceId`);--> statement-breakpoint
CREATE INDEX `workExperienceReference_contactId_idx` ON `workExperienceReference_table` (`contactId`);--> statement-breakpoint
CREATE UNIQUE INDEX `workExperienceReference_pair_unq` ON `workExperienceReference_table` (`workExperienceId`,`contactId`) WHERE "workExperienceReference_table"."objectDeleted" is null;--> statement-breakpoint
CREATE INDEX `applicationProCon_applicationTrackerId_idx` ON `applicationProCon_table` (`applicationTrackerId`);--> statement-breakpoint
CREATE INDEX `applicationQuestion_applicationTrackerId_idx` ON `applicationQuestion_table` (`applicationTrackerId`);--> statement-breakpoint
CREATE INDEX `applicationDocument_applicationTrackerId_idx` ON `applicationDocument_table` (`applicationTrackerId`);--> statement-breakpoint
CREATE UNIQUE INDEX `applicationDocument_file_unq` ON `applicationDocument_table` (`applicationTrackerId`,`fileHash`) WHERE "applicationDocument_table"."objectDeleted" is null and "applicationDocument_table"."fileHash" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX `applicationDocument_document_unq` ON `applicationDocument_table` (`applicationTrackerId`,`documentId`) WHERE "applicationDocument_table"."objectDeleted" is null and "applicationDocument_table"."documentId" is not null;--> statement-breakpoint
CREATE INDEX `applicationContact_applicationTrackerId_idx` ON `applicationContact_table` (`applicationTrackerId`);--> statement-breakpoint
CREATE INDEX `applicationContact_contactId_idx` ON `applicationContact_table` (`contactId`);--> statement-breakpoint
CREATE UNIQUE INDEX `applicationContact_pair_unq` ON `applicationContact_table` (`applicationTrackerId`,`contactId`) WHERE "applicationContact_table"."objectDeleted" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `skill_name_unq` ON `skill_table` (lower("name")) WHERE "skill_table"."objectDeleted" is null;--> statement-breakpoint
CREATE INDEX `award_workExperienceId_idx` ON `award_table` (`workExperienceId`);--> statement-breakpoint
CREATE INDEX `navigatorFolder_jobSearchId_idx` ON `navigatorFolder_table` (`jobSearchId`);--> statement-breakpoint
CREATE INDEX `navigatorFolder_parentId_idx` ON `navigatorFolder_table` (`parentId`);--> statement-breakpoint
CREATE INDEX `jobSearchActivity_jobSearchId_idx` ON `jobSearchActivity_table` (`jobSearchId`);