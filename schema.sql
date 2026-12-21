-- Installed by the database owner. All add-on data stays in its own schema.
CREATE SCHEMA postiz_approvals;
SET LOCAL search_path=postiz_approvals,public;
CREATE TABLE configuration (
 id text PRIMARY KEY, enabled boolean NOT NULL DEFAULT false,
 required boolean NOT NULL DEFAULT false CHECK (not required or enabled),
 comments boolean NOT NULL DEFAULT false, approvals boolean NOT NULL DEFAULT false,
 comment_to text[] NOT NULL DEFAULT '{}', approval_to text[] NOT NULL DEFAULT '{}',
 version integer NOT NULL DEFAULT 0
);
CREATE TABLE authors (post text PRIMARY KEY, member text NOT NULL);
CREATE TABLE decisions (post text, revision text, reviewer text NOT NULL,
 approved timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(post,revision));
CREATE TABLE permits (post text PRIMARY KEY, root text NOT NULL, stamp text NOT NULL);
CREATE INDEX ON permits(root);
CREATE TABLE events (id text PRIMARY KEY, post text NOT NULL, kind text NOT NULL,
 created timestamptz NOT NULL DEFAULT now(), processed boolean NOT NULL DEFAULT false);
CREATE TABLE deliveries (event text REFERENCES events, recipient text,
 attempts integer NOT NULL DEFAULT 0, due timestamptz DEFAULT now(), sent timestamptz,
 PRIMARY KEY(event,recipient));
CREATE VIEW channels AS SELECT i.id,i."organizationId" org,c.id customer,c.name
 FROM public."Integration" i JOIN public."Customer" c ON c.id=i."customerId" AND c."orgId"=i."organizationId"
 WHERE c."deletedAt" IS NULL AND i."deletedAt" IS NULL AND NOT i.disabled;
CREATE VIEW groups AS SELECT id,name,"orgId" org FROM public."Customer" WHERE "deletedAt" IS NULL;
CREATE VIEW members AS SELECT u.id,u.email,m."organizationId" org
 FROM public."User" u JOIN public."UserOrganization" m ON u.id=m."userId" WHERE NOT m.disabled;
CREATE FUNCTION stamp(p public."Post") RETURNS text LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT encode(sha256(convert_to(jsonb_build_array(p.id,p."integrationId",p.content,p.title,p.description,
 p.image::jsonb,p.settings::jsonb,p."publishDate",p.delay,p."intervalInDays",p."parentPostId")::text,'UTF8')),'hex')
$$;
CREATE VIEW entries AS SELECT p.id,p."integrationId" channel,p."organizationId" org,
 p."parentPostId" parent,p."creationMethod" method,p."createdAt" created,p."updatedAt" changed,
 p.state,stamp(p) stamp FROM public."Post" p WHERE p."deletedAt" IS NULL;
CREATE FUNCTION check_queue() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path=pg_catalog,postiz_approvals AS $$
BEGIN
 IF NEW."deletedAt" IS NOT NULL OR NEW.state='DRAFT' THEN
   IF TG_OP='UPDATE' AND (OLD."updatedAt" IS DISTINCT FROM NEW."updatedAt" OR NEW."deletedAt" IS NOT NULL) THEN
     DELETE FROM permits WHERE root=coalesce((SELECT root FROM permits WHERE post=OLD.id),OLD.id);
   END IF;
   RETURN NEW;
 END IF;
 IF NEW.state <> 'QUEUE' THEN RETURN NEW; END IF;
 IF NOT EXISTS (SELECT FROM public."Integration" i JOIN configuration c ON c.id=i."customerId"
                WHERE i.id=NEW."integrationId" AND c.required) THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND OLD.state='QUEUE' AND OLD."deletedAt" IS NULL AND stamp(OLD)=stamp(NEW)
 THEN RETURN NEW; END IF;
 IF NOT EXISTS (SELECT FROM permits a WHERE a.post=NEW.id AND a.stamp=stamp(NEW))
 THEN RAISE EXCEPTION 'Approval required. Save a draft and request approval for this version.'; END IF;
 RETURN NEW;
END $$;
CREATE FUNCTION on_comment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path=pg_catalog,postiz_approvals AS $$
BEGIN
 IF NEW."deletedAt" IS NULL THEN
  INSERT INTO events(id,post,kind) VALUES ('comment:'||NEW.id, NEW."postId",'comment') ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER postiz_approval_queue BEFORE INSERT OR UPDATE ON public."Post" FOR EACH ROW EXECUTE FUNCTION check_queue();
CREATE TRIGGER postiz_approval_comment AFTER INSERT ON public."Comments" FOR EACH ROW EXECUTE FUNCTION on_comment();
GRANT USAGE ON SCHEMA postiz_approvals TO postiz_approvals;
GRANT SELECT ON ALL TABLES IN SCHEMA postiz_approvals TO postiz_approvals;
GRANT INSERT,UPDATE ON configuration,events,deliveries TO postiz_approvals;
GRANT INSERT ON authors,decisions TO postiz_approvals;
GRANT INSERT,UPDATE,DELETE ON permits TO postiz_approvals;
