# Project Agent Constraints

## Prisma and MySQL schema compatibility

- Treat `apps/api/prisma/schema.mysql.prisma` as the production deployment
  schema and `apps/api/prisma/schema.sqlite.prisma` as the local development
  schema. Any data-model change must preserve equivalent behavior in both
  files.
- MySQL does not accept literal defaults on large-object or text column types.
  Never add `@default("...")` to a field using `@db.LongText`, `@db.Text`,
  `@db.MediumText`, `@db.TinyText`, or another MySQL BLOB/TEXT/JSON type.
- When a non-null large-text field needs a default in the MySQL schema, use a
  MySQL expression default. For example:

  ```prisma
  description String @default(dbgenerated("('')")) @db.LongText
  payload     String @default(dbgenerated("('[]')")) @db.LongText
  ```

- Validate schema changes with the MySQL Prisma schema before considering the
  task complete. The generated SQL must use expression syntax such as
  `LONGTEXT NOT NULL DEFAULT ('')`, not `LONGTEXT NOT NULL DEFAULT ''`.
- This rule prevents the deployment failure:
  `Error: BLOB, TEXT, GEOMETRY or JSON column 'description' can't have a default value`.
