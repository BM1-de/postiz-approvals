CREATE ROLE postiz_approvals LOGIN;
CREATE TABLE fixture_marker (id text);
INSERT INTO fixture_marker VALUES ('synthetic');
CREATE TABLE "Customer" (id text, name text,"orgId" text,"deletedAt" timestamp);
CREATE TABLE "Integration" (id text,"organizationId" text,"customerId" text,"deletedAt" timestamp, disabled boolean default false);
CREATE TABLE "User" (id text,email text);
CREATE TABLE "UserOrganization" ("userId" text,"organizationId" text,disabled boolean default false);
CREATE TABLE "Comments" (id text,content text,"organizationId" text,"postId" text,"updatedAt" timestamp,"deletedAt" timestamp);
CREATE TABLE "Post" (id text primary key, "integrationId" text,"organizationId" text,
  "parentPostId" text,"creationMethod" text,"createdAt" timestamp,"updatedAt" timestamp,
  "deletedAt" timestamp,state text,content text,title text,description text,image text,
  settings text,"publishDate" timestamp,delay integer,"intervalInDays" integer);
INSERT INTO "Customer" VALUES ('cust','Example','org');
INSERT INTO "Integration" VALUES ('chan','org','cust');
INSERT INTO "User" VALUES ('u','author@example.org');
INSERT INTO "UserOrganization" VALUES ('u','org');
INSERT INTO "Post" (id,"integrationId","organizationId","creationMethod","updatedAt",state,content)
 VALUES ('post12345','chan','org','WEB','2026-01-01','DRAFT','test');
