import { typeid } from 'uniku/typeid'

declare const dynamicPrefix: string
declare const eitherPrefix: 'user' | 'org'

export const literal: `user_${string}` = typeid('user')
export const fromBytes: `user_${string}` = typeid.fromBytes('user', new Uint8Array(16))
export const fromUuid: `user_${string}` = typeid.fromUuid('user', '018e5e5c-7c8a-7000-8000-000000000000')
export const either: `user_${string}` | `org_${string}` = typeid(eitherPrefix)
export const dynamic: string = typeid(dynamicPrefix)
export const unprefixed: string = typeid('')
export const buffer: Uint8Array = typeid('user', undefined, new Uint8Array(16))

// @ts-expect-error an ID with one literal prefix is not assignable to another.
export const wrongPrefix: `org_${string}` = typeid('user')
// @ts-expect-error a prefix known only at runtime proves nothing about the result.
export const unknownPrefix: `user_${string}` = typeid(dynamicPrefix)
// @ts-expect-error the empty prefix omits the separator.
export const noSeparator: `_${string}` = typeid('')
