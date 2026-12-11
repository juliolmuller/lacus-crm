-- Additive and backward compatible: a new origin for deals opened by the prospecting upsert (#129).
ALTER TYPE "public"."actor_source" ADD VALUE 'prospecting';
