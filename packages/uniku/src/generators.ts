/**
 * The canonical, ordered list of ID generators supported by uniku.
 *
 * Tools such as `@uniku/cli` derive the generator names they support from this list.
 */
// Plain `as const` (not `as const satisfies readonly string[]`): the `satisfies`
// wrapper defeats isolatedDeclarations' trivial declaration emit for this export.
// All members are string literals, so the shape guard adds nothing here anyway.
export const ID_GENERATORS = [
  'uuid',
  'ulid',
  'typeid',
  'nanoid',
  'cuid',
  'ksuid',
  'objectid',
  'tsid',
  'xid',
  'sqid',
] as const

/**
 * The union of ID generators supported by uniku, derived from {@link ID_GENERATORS}.
 */
export type IdGenerator = (typeof ID_GENERATORS)[number]
