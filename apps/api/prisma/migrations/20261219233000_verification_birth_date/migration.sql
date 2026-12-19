-- Birth date typed with the CPF on the verification: 18 or older, and with the CPF it lets the admin check the
-- name on the Receita Federal site. Empty on verifications sent before.
ALTER TABLE "verifications" ADD COLUMN "birth_date" DATE;
