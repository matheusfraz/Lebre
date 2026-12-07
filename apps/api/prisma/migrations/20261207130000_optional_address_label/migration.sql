-- The address is named by its street and number; "Casa"/"Trabalho" is an optional classification.
ALTER TABLE "addresses" ALTER COLUMN "label" DROP NOT NULL;
