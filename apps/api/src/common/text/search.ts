import { Prisma } from '../../generated/prisma/client.js';

/** Lowercase without accents, so "Joao" finds "João". Keep in step with `foldSql`. */
export const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** The same folding in SQL, without the unaccent extension: the accented letters of Portuguese (upper case too, whatever the collation). */
export const foldSql = (column: Prisma.Sql) =>
  Prisma.sql`translate(lower(${column}), 'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
    'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')`;

/** Escapes LIKE wildcards typed by the user, so "%" and "_" are plain characters. */
export const likeLiteral = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);
