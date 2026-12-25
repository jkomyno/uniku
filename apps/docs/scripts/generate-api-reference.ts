import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

type ApiExample = {
  input: string
  output: string
}

type GeneratorDefinition = {
  examples: Record<string, ApiExample>
  id: string
  exportName: string
  sourceExportName?: string
  sourcePath: string
  typeName: string
}

type ApiSignature = {
  description?: string
  text: string
}

type ApiOptionField = {
  description?: string
  name: string
  optional: boolean
  type: string
}

type ApiOptions = {
  fields: ApiOptionField[]
  typeName: string
}

type ApiMember = {
  example: ApiExample
  name: string
  options?: ApiOptions
  signatures: ApiSignature[]
}

type GeneratorApi = {
  /** Whether the first member is the generator call itself. */
  callable: boolean
  description?: string
  members: ApiMember[]
  sourcePath: string
}

const docsRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const repositoryRoot = resolve(docsRoot, '../..')
const outputPath = resolve(docsRoot, 'src/generated/api-reference.ts')

const generators: GeneratorDefinition[] = [
  {
    examples: {
      isValid: { input: "uuid.isValid('6ba7b810-9dad-11d1-80b4-00c04fd430c8')", output: 'true' },
      version: { input: "uuid.version('6ba7b810-9dad-11d1-80b4-00c04fd430c8')", output: '1' },
      toBytes: {
        input: "uuid.toBytes('6ba7b810-9dad-11d1-80b4-00c04fd430c8')",
        output: 'Uint8Array [107, 167, 184, 16, 157, 173, 17, 209, 128, 180, 0, 192, 79, 212, 48, 200]',
      },
      fromBytes: {
        input:
          'uuid.fromBytes(Uint8Array.from([107, 167, 184, 16, 157, 173, 17, 209, 128, 180, 0, 192, 79, 212, 48, 200]))',
        output: "'6ba7b810-9dad-11d1-80b4-00c04fd430c8'",
      },
      NIL: { input: 'uuid.NIL', output: "'00000000-0000-0000-0000-000000000000'" },
      MAX: { input: 'uuid.MAX', output: "'ffffffff-ffff-ffff-ffff-ffffffffffff'" },
    },
    id: 'uuid',
    exportName: 'uuid',
    sourcePath: 'packages/uniku/src/uuid/uuid.ts',
    typeName: 'Uuid',
  },
  {
    examples: {
      uuidv4: {
        input: 'uuidv4()',
        output: "'cb688bf0-b80c-4931-91cd-8c31b8d9d131'",
      },
      toBytes: {
        input: "uuidv4.toBytes('cb688bf0-b80c-4931-91cd-8c31b8d9d131')",
        output: 'Uint8Array [203, 104, 139, 240, 184, 12, 73, 49, 145, 205, 140, 49, 184, 217, 209, 49]',
      },
      fromBytes: {
        input:
          'uuidv4.fromBytes(Uint8Array.from([203, 104, 139, 240, 184, 12, 73, 49, 145, 205, 140, 49, 184, 217, 209, 49]))',
        output: "'cb688bf0-b80c-4931-91cd-8c31b8d9d131'",
      },
      isValid: { input: "uuidv4.isValid('cb688bf0-b80c-4931-91cd-8c31b8d9d131')", output: 'true' },
      NIL: { input: 'uuidv4.NIL', output: "'00000000-0000-0000-0000-000000000000'" },
      MAX: { input: 'uuidv4.MAX', output: "'ffffffff-ffff-ffff-ffff-ffffffffffff'" },
    },
    id: 'uuid-v4',
    exportName: 'uuidv4',
    sourcePath: 'packages/uniku/src/uuid/v4.ts',
    typeName: 'UuidV4',
  },
  {
    examples: {
      uuidv5: {
        input: "uuidv5('www.example.com', uuidv5.DNS)",
        output: "'2ed6657d-e927-568b-95e1-2665a8aea6a2'",
      },
      namespace: {
        input: "uuidv5.namespace(uuidv5.URL)('https://example.com/')",
        output: "'dd2c1780-811a-5296-81c5-178a0ef488bc'",
      },
      toBytes: {
        input: "uuidv5.toBytes('2ed6657d-e927-568b-95e1-2665a8aea6a2')",
        output: 'Uint8Array [46, 214, 101, 125, 233, 39, 86, 139, 149, 225, 38, 101, 168, 174, 166, 162]',
      },
      fromBytes: {
        input:
          'uuidv5.fromBytes(Uint8Array.from([46, 214, 101, 125, 233, 39, 86, 139, 149, 225, 38, 101, 168, 174, 166, 162]))',
        output: "'2ed6657d-e927-568b-95e1-2665a8aea6a2'",
      },
      isValid: { input: "uuidv5.isValid('2ed6657d-e927-568b-95e1-2665a8aea6a2')", output: 'true' },
      DNS: { input: 'uuidv5.DNS', output: "'6ba7b810-9dad-11d1-80b4-00c04fd430c8'" },
      URL: { input: 'uuidv5.URL', output: "'6ba7b811-9dad-11d1-80b4-00c04fd430c8'" },
      OID: { input: 'uuidv5.OID', output: "'6ba7b812-9dad-11d1-80b4-00c04fd430c8'" },
      X500: { input: 'uuidv5.X500', output: "'6ba7b814-9dad-11d1-80b4-00c04fd430c8'" },
      NIL: { input: 'uuidv5.NIL', output: "'00000000-0000-0000-0000-000000000000'" },
      MAX: { input: 'uuidv5.MAX', output: "'ffffffff-ffff-ffff-ffff-ffffffffffff'" },
    },
    id: 'uuid-v5',
    exportName: 'uuidv5',
    sourcePath: 'packages/uniku/src/uuid/v5.ts',
    typeName: 'UuidV5',
  },
  {
    examples: {
      uuidv7: {
        input: 'uuidv7()',
        output: "'019f5732-0342-75f9-9efd-fc3c1f8da7fd'",
      },
      toBytes: {
        input: "uuidv7.toBytes('019f5732-0342-75f9-9efd-fc3c1f8da7fd')",
        output: 'Uint8Array [1, 159, 87, 50, 3, 66, 117, 249, 158, 253, 252, 60, 31, 141, 167, 253]',
      },
      fromBytes: {
        input:
          'uuidv7.fromBytes(Uint8Array.from([1, 159, 87, 50, 3, 66, 117, 249, 158, 253, 252, 60, 31, 141, 167, 253]))',
        output: "'019f5732-0342-75f9-9efd-fc3c1f8da7fd'",
      },
      timestamp: { input: "uuidv7.timestamp('019f5732-0342-75f9-9efd-fc3c1f8da7fd')", output: '1783874323266' },
      min: { input: 'uuidv7.min(1783874323266)', output: "'019f5732-0342-7000-8000-000000000000'" },
      max: { input: 'uuidv7.max(1783874323266)', output: "'019f5732-0342-7fff-bfff-ffffffffffff'" },
      isValid: { input: "uuidv7.isValid('019f5732-0342-75f9-9efd-fc3c1f8da7fd')", output: 'true' },
      NIL: { input: 'uuidv7.NIL', output: "'00000000-0000-0000-0000-000000000000'" },
      MAX: { input: 'uuidv7.MAX', output: "'ffffffff-ffff-ffff-ffff-ffffffffffff'" },
    },
    id: 'uuid-v7',
    exportName: 'uuidv7',
    sourcePath: 'packages/uniku/src/uuid/v7.ts',
    typeName: 'UuidV7',
  },
  {
    examples: {
      uuidv8: {
        input: 'uuidv8(Uint8Array.of(92, 20, 107, 20, 60, 82, 74, 253, 147, 138, 55, 93, 13, 241, 251, 246))',
        output: "'5c146b14-3c52-8afd-938a-375d0df1fbf6'",
      },
      toBytes: {
        input: "uuidv8.toBytes('5c146b14-3c52-8afd-938a-375d0df1fbf6')",
        output: 'Uint8Array [92, 20, 107, 20, 60, 82, 138, 253, 147, 138, 55, 93, 13, 241, 251, 246]',
      },
      fromBytes: {
        input:
          'uuidv8.fromBytes(Uint8Array.of(92, 20, 107, 20, 60, 82, 138, 253, 147, 138, 55, 93, 13, 241, 251, 246))',
        output: "'5c146b14-3c52-8afd-938a-375d0df1fbf6'",
      },
      isValid: { input: "uuidv8.isValid('5c146b14-3c52-8afd-938a-375d0df1fbf6')", output: 'true' },
      NIL: { input: 'uuidv8.NIL', output: "'00000000-0000-0000-0000-000000000000'" },
      MAX: { input: 'uuidv8.MAX', output: "'ffffffff-ffff-ffff-ffff-ffffffffffff'" },
    },
    id: 'uuid-v8',
    exportName: 'uuidv8',
    sourcePath: 'packages/uniku/src/uuid/v8.ts',
    typeName: 'UuidV8',
  },
  {
    examples: {
      ulid: {
        input: 'ulid()',
        output: "'01KXBK40T3EQW5BGTMQRX89PTA'",
      },
      toBytes: {
        input: "ulid.toBytes('01KXBK40T3EQW5BGTMQRX89PTA')",
        output: 'Uint8Array [1, 159, 87, 50, 3, 67, 117, 248, 85, 195, 84, 190, 58, 132, 219, 74]',
      },
      fromBytes: {
        input: 'ulid.fromBytes(Uint8Array.from([1, 159, 87, 50, 3, 67, 117, 248, 85, 195, 84, 190, 58, 132, 219, 74]))',
        output: "'01KXBK40T3EQW5BGTMQRX89PTA'",
      },
      timestamp: { input: "ulid.timestamp('01KXBK40T3EQW5BGTMQRX89PTA')", output: '1783874323267' },
      min: { input: 'ulid.min(1783874323267)', output: "'01KXBK40T30000000000000000'" },
      max: { input: 'ulid.max(1783874323267)', output: "'01KXBK40T3ZZZZZZZZZZZZZZZZ'" },
      isValid: { input: "ulid.isValid('01KXBK40T3EQW5BGTMQRX89PTA')", output: 'true' },
      NIL: { input: 'ulid.NIL', output: "'00000000000000000000000000'" },
      MAX: { input: 'ulid.MAX', output: "'7ZZZZZZZZZZZZZZZZZZZZZZZZZ'" },
    },
    id: 'ulid',
    exportName: 'ulid',
    sourcePath: 'packages/uniku/src/ulid/ulid.ts',
    typeName: 'Ulid',
  },
  {
    examples: {
      typeid: {
        input: "typeid('user')",
        output: "'user_01kxbk40t3egn9xec2thzpa2w7'",
      },
      toBytes: {
        input: "typeid.toBytes('user_01kxbk40t3egn9xec2thzpa2w7')",
        output: 'Uint8Array [1, 159, 87, 50, 3, 67, 116, 42, 158, 185, 130, 212, 127, 101, 11, 135]',
      },
      fromBytes: {
        input:
          "typeid.fromBytes('user', Uint8Array.from([1, 159, 87, 50, 3, 67, 116, 42, 158, 185, 130, 212, 127, 101, 11, 135]))",
        output: "'user_01kxbk40t3egn9xec2thzpa2w7'",
      },
      toUuid: {
        input: "typeid.toUuid('user_01kxbk40t3egn9xec2thzpa2w7')",
        output: "'019f5732-0343-742a-9eb9-82d47f650b87'",
      },
      fromUuid: {
        input: "typeid.fromUuid('user', '019f5732-0343-742a-9eb9-82d47f650b87')",
        output: "'user_01kxbk40t3egn9xec2thzpa2w7'",
      },
      timestamp: { input: "typeid.timestamp('user_01kxbk40t3egn9xec2thzpa2w7')", output: '1783874323267' },
      min: { input: "typeid.min('user', 1783874323267)", output: "'user_01kxbk40t3e008000000000000'" },
      max: { input: "typeid.max('user', 1783874323267)", output: "'user_01kxbk40t3fzzvzzzzzzzzzzzz'" },
      prefix: { input: "typeid.prefix('user_01kxbk40t3egn9xec2thzpa2w7')", output: "'user'" },
      suffix: { input: "typeid.suffix('user_01kxbk40t3egn9xec2thzpa2w7')", output: "'01kxbk40t3egn9xec2thzpa2w7'" },
      isValid: { input: "typeid.isValid('user_01kxbk40t3egn9xec2thzpa2w7')", output: 'true' },
    },
    id: 'typeid',
    exportName: 'typeid',
    sourcePath: 'packages/uniku/src/typeid/typeid.ts',
    typeName: 'Typeid',
  },
  {
    examples: {
      cuidv2: {
        input: 'cuidv2()',
        output: "'rqa97fgr3wexenbnth08ihdk'",
      },
      isValid: { input: "cuidv2.isValid('rqa97fgr3wexenbnth08ihdk')", output: 'true' },
    },
    id: 'cuid-v2',
    exportName: 'cuidv2',
    sourceExportName: 'cuid2',
    sourcePath: 'packages/uniku/src/cuid2/cuid2.ts',
    typeName: 'Cuid2',
  },
  {
    examples: {
      nanoid: {
        input: 'nanoid()',
        output: "'tCDaBJOIwLpjLMxN_DYdU'",
      },
      isValid: { input: "nanoid.isValid('tCDaBJOIwLpjLMxN_DYdU')", output: 'true' },
      create: { input: "nanoid.create({ alphabet: '0123456789abcdef', length: 12 })()", output: "'4f90d13a42bc'" },
    },
    id: 'nanoid',
    exportName: 'nanoid',
    sourcePath: 'packages/uniku/src/nanoid/nanoid.ts',
    typeName: 'Nanoid',
  },
  {
    examples: {
      sqid: { input: 'sqid([1, 2, 3])', output: "'86Rf07'" },
      decode: { input: "sqid.decode('86Rf07')", output: '[1, 2, 3]' },
      isValid: { input: "sqid.isValid('86Rf07')", output: 'true' },
      create: { input: 'sqid.create({ minLength: 10 })([1, 2, 3])', output: "'86Rf07xd4z'" },
    },
    id: 'sqid',
    exportName: 'sqid',
    sourcePath: 'packages/uniku/src/sqid/sqid.ts',
    typeName: 'SqidGenerator',
  },
  {
    examples: {
      ksuid: {
        input: 'ksuid()',
        output: "'3GPXkrDipgmtLBpkbfrWSPz8a4F'",
      },
      toBytes: {
        input: "ksuid.toBytes('3GPXkrDipgmtLBpkbfrWSPz8a4F')",
        output: 'Uint8Array [22, 225, 117, 19, 120, 60, 250, 61, 34, 48, 251, 162, 113, 208, 26, 211, 45, 233, 80, 7]',
      },
      fromBytes: {
        input:
          'ksuid.fromBytes(Uint8Array.from([22, 225, 117, 19, 120, 60, 250, 61, 34, 48, 251, 162, 113, 208, 26, 211, 45, 233, 80, 7]))',
        output: "'3GPXkrDipgmtLBpkbfrWSPz8a4F'",
      },
      timestamp: { input: "ksuid.timestamp('3GPXkrDipgmtLBpkbfrWSPz8a4F')", output: '1783874323000' },
      min: { input: 'ksuid.min(1783874323000)', output: "'3GPXknYpt2F3ot0EIpwNhtd3Xqi'" },
      max: { input: 'ksuid.max(1783874323000)', output: "'3GPXkvLtvFVPuMg02zjWUmkJFSp'" },
      isValid: { input: "ksuid.isValid('3GPXkrDipgmtLBpkbfrWSPz8a4F')", output: 'true' },
      NIL: { input: 'ksuid.NIL', output: "'000000000000000000000000000'" },
      MAX: { input: 'ksuid.MAX', output: "'aWgEPTl1tmebfsQzFP4bxwgy80V'" },
    },
    id: 'ksuid',
    exportName: 'ksuid',
    sourcePath: 'packages/uniku/src/ksuid/ksuid.ts',
    typeName: 'Ksuid',
  },
  {
    examples: {
      objectid: {
        input: 'objectid()',
        output: "'6a53c3139f0aac9835059f6f'",
      },
      toBytes: {
        input: "objectid.toBytes('6a53c3139f0aac9835059f6f')",
        output: 'Uint8Array [106, 83, 195, 19, 159, 10, 172, 152, 53, 5, 159, 111]',
      },
      fromBytes: {
        input: 'objectid.fromBytes(Uint8Array.from([106, 83, 195, 19, 159, 10, 172, 152, 53, 5, 159, 111]))',
        output: "'6a53c3139f0aac9835059f6f'",
      },
      timestamp: { input: "objectid.timestamp('6a53c3139f0aac9835059f6f')", output: '1783874323000' },
      min: { input: 'objectid.min(1783874323000)', output: "'6a53c3130000000000000000'" },
      max: { input: 'objectid.max(1783874323000)', output: "'6a53c313ffffffffffffffff'" },
      isValid: { input: "objectid.isValid('6a53c3139f0aac9835059f6f')", output: 'true' },
      NIL: { input: 'objectid.NIL', output: "'000000000000000000000000'" },
      MAX: { input: 'objectid.MAX', output: "'ffffffffffffffffffffffff'" },
    },
    id: 'objectid',
    exportName: 'objectid',
    sourcePath: 'packages/uniku/src/objectid/objectid.ts',
    typeName: 'ObjectId',
  },
  {
    examples: {
      tsid: {
        input: 'tsid()',
        output: '864184007999370855n',
      },
      toBytes: {
        input: 'tsid.toBytes(864184007999370855n)',
        output: 'Uint8Array [11, 254, 50, 198, 209, 96, 54, 103]',
      },
      fromBytes: {
        input: 'tsid.fromBytes(Uint8Array.from([11, 254, 50, 198, 209, 96, 54, 103]))',
        output: '864184007999370855n',
      },
      toString: { input: 'tsid.toString(864184007999370855n)', output: "'0QZHJRV8P0DK7'" },
      fromString: { input: "tsid.fromString('0QZHJRV8P0DK7')", output: '864184007999370855n' },
      timestamp: { input: 'tsid.timestamp(864184007999370855n)', output: '1783874323269' },
      min: { input: 'tsid.min(1783874323269)', output: '864184007997259776n' },
      max: { input: 'tsid.max(1783874323269)', output: '864184008001454079n' },
      create: {
        input: 'tsid.create({ node: 7 })({ msecs: 1783874323269, counter: 0 })',
        output: '864184007997288448n',
      },
      isValid: { input: 'tsid.isValid(864184007999370855n)', output: 'true' },
      NIL: { input: 'tsid.NIL', output: '0n' },
      MAX: { input: 'tsid.MAX', output: '18446744073709551615n' },
    },
    id: 'tsid',
    exportName: 'tsid',
    sourcePath: 'packages/uniku/src/tsid/tsid.ts',
    typeName: 'Tsid',
  },
  {
    examples: {
      xid: {
        input: 'xid()',
        output: "'9m4e2mr0ui3e8a215n4g'",
      },
      toBytes: {
        input: "xid.toBytes('9m4e2mr0ui3e8a215n4g')",
        output: 'Uint8Array [77, 136, 225, 91, 96, 244, 134, 228, 40, 65, 45, 201]',
      },
      fromBytes: {
        input: 'xid.fromBytes(Uint8Array.from([77, 136, 225, 91, 96, 244, 134, 228, 40, 65, 45, 201]))',
        output: "'9m4e2mr0ui3e8a215n4g'",
      },
      timestamp: { input: "xid.timestamp('9m4e2mr0ui3e8a215n4g')", output: '1300816219000' },
      min: { input: 'xid.min(1300816219000)', output: "'9m4e2mo0000000000000'" },
      max: { input: 'xid.max(1300816219000)', output: "'9m4e2mvvvvvvvvvvvvvg'" },
      isValid: { input: "xid.isValid('9m4e2mr0ui3e8a215n4g')", output: 'true' },
      NIL: { input: 'xid.NIL', output: "'00000000000000000000'" },
      MAX: { input: 'xid.MAX', output: "'vvvvvvvvvvvvvvvvvvvg'" },
    },
    id: 'xid',
    exportName: 'xid',
    sourcePath: 'packages/uniku/src/xid/xid.ts',
    typeName: 'Xid',
  },
]

function jsDocText(node: ts.Node): string | undefined {
  // SAFETY: the TypeScript parser attaches parsed JSDoc blocks to nodes as `jsDoc`, which the public types omit.
  const jsDoc = (node as ts.Node & { jsDoc?: readonly ts.JSDoc[] }).jsDoc ?? []
  const comments = jsDoc
    .flatMap((comment) => {
      // oxlint-disable-next-line anti-slop/no-runtime-typeof -- TypeScript types a JSDoc comment as string | NodeArray<JSDocComment>
      if (typeof comment.comment === 'string') return [comment.comment]
      return comment.comment?.map((part) => part.text) ?? []
    })
    .map((comment) => comment.replace(/\s+/g, ' ').trim())
    .filter(Boolean)

  return comments.join(' ') || undefined
}

function findTypeAlias(sourceFile: ts.SourceFile, typeName: string): ts.TypeAliasDeclaration {
  for (const statement of sourceFile.statements) {
    if (ts.isTypeAliasDeclaration(statement) && statement.name.text === typeName) return statement
  }

  throw new Error(`Could not find exported type ${typeName} in ${sourceFile.fileName}`)
}

function findExportDescription(sourceFile: ts.SourceFile, exportName: string): string | undefined {
  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement)) continue
    if (
      statement.declarationList.declarations.some((declaration) => declaration.name.getText(sourceFile) === exportName)
    ) {
      return jsDocText(statement)
    }
  }

  return undefined
}

function callSignature(exportName: string, member: ts.CallSignatureDeclaration, sourceFile: ts.SourceFile): string {
  return `${exportName}${member.getText(sourceFile).replace(/;$/, '')}`
}

function memberSignature(member: ts.PropertySignature | ts.MethodSignature, sourceFile: ts.SourceFile): string {
  return member.getText(sourceFile).replace(/;$/, '')
}

function exampleFor(name: string, examples: Record<string, ApiExample>, typeName: string): ApiExample {
  const example = examples[name]
  if (!example) throw new Error(`Could not find an example for ${typeName}.${name}`)
  return example
}

function findTypeAliasByName(sourceFile: ts.SourceFile, typeName: string): ts.TypeAliasDeclaration | undefined {
  for (const statement of sourceFile.statements) {
    if (ts.isTypeAliasDeclaration(statement) && statement.name.text === typeName) return statement
  }
  return undefined
}

/**
 * Resolves an options type name to the members of its type literal or
 * intersection, following simple `type X = Y` alias chains across source files
 * already loaded into the program (for example `TypeidOptions = UuidV7Options`).
 */
function resolveOptionsMembers(
  program: ts.Program,
  sourceFile: ts.SourceFile,
  typeName: string,
): { members: readonly ts.TypeElement[]; sourceFile: ts.SourceFile } | undefined {
  let currentFile = sourceFile
  let currentName = typeName

  for (let depth = 0; depth < 5; depth += 1) {
    const alias = findTypeAliasByName(currentFile, currentName)
    if (!alias) return undefined
    if (ts.isTypeLiteralNode(alias.type) || ts.isIntersectionTypeNode(alias.type)) {
      return { members: typeMembers(alias.type, currentFile), sourceFile: currentFile }
    }
    if (!ts.isTypeReferenceNode(alias.type)) return undefined

    const nextName = alias.type.typeName.getText(currentFile)
    const nextFile = program
      .getSourceFiles()
      .find((candidate) => !candidate.fileName.includes('node_modules') && findTypeAliasByName(candidate, nextName))
    if (!nextFile) return undefined

    currentFile = nextFile
    currentName = nextName
  }

  return undefined
}

function optionFieldsFor(members: readonly ts.TypeElement[], sourceFile: ts.SourceFile): ApiOptionField[] {
  const fields: ApiOptionField[] = []

  for (const member of members) {
    if (!ts.isPropertySignature(member) || !member.name) continue
    fields.push({
      description: jsDocText(member),
      name: member.name.getText(sourceFile),
      optional: member.questionToken !== undefined,
      type: member.type ? member.type.getText(sourceFile) : 'unknown',
    })
  }

  return fields
}

function optionsFor(program: ts.Program, sourceFile: ts.SourceFile, optionsTypeName: string): ApiOptions | undefined {
  const resolved = resolveOptionsMembers(program, sourceFile, optionsTypeName)
  if (!resolved) return undefined

  return {
    fields: optionFieldsFor(resolved.members, resolved.sourceFile),
    typeName: optionsTypeName,
  }
}

function typeMembers(type: ts.TypeNode, sourceFile: ts.SourceFile): readonly ts.TypeElement[] {
  if (ts.isTypeLiteralNode(type)) return type.members
  if (ts.isIntersectionTypeNode(type)) {
    return type.types.flatMap((part) => {
      if (ts.isTypeLiteralNode(part)) return [...part.members]
      if (ts.isTypeReferenceNode(part)) {
        const alias = findTypeAlias(sourceFile, part.typeName.getText(sourceFile))
        if (ts.isTypeLiteralNode(alias.type)) return [...alias.type.members]
      }
      throw new Error(`Expected a type literal or alias in ${part.getText(sourceFile)}`)
    })
  }
  throw new Error(`Expected a type literal or intersection in ${type.getText(sourceFile)}`)
}

function membersFor(
  program: ts.Program,
  typeAlias: ts.TypeAliasDeclaration,
  exportName: string,
  examples: Record<string, ApiExample>,
  sourceFile: ts.SourceFile,
): ApiMember[] {
  const declarations = typeMembers(typeAlias.type, sourceFile)
  const callSignatures = declarations.filter(ts.isCallSignatureDeclaration)
  const members: ApiMember[] = []

  if (callSignatures.length > 0) {
    members.push({
      example: exampleFor(exportName, examples, typeAlias.name.text),
      name: exportName,
      options: optionsFor(program, sourceFile, `${typeAlias.name.text}Options`),
      signatures: callSignatures.map((member) => ({
        description: jsDocText(member),
        text: callSignature(exportName, member, sourceFile),
      })),
    })
  }

  for (const member of declarations) {
    if (!ts.isPropertySignature(member) && !ts.isMethodSignature(member)) continue
    if (!member.name) continue
    const optionsType = ts.isMethodSignature(member)
      ? member.parameters.find((parameter) => parameter.name.getText(sourceFile) === 'options')?.type
      : undefined
    members.push({
      example: exampleFor(member.name.getText(sourceFile), examples, typeAlias.name.text),
      name: member.name.getText(sourceFile),
      options: optionsType && optionsFor(program, sourceFile, optionsType.getText(sourceFile)),
      signatures: [{ description: jsDocText(member), text: memberSignature(member, sourceFile) }],
    })
  }

  return members
}

function generate() {
  const sourcePaths = generators.map(({ sourcePath }) => resolve(repositoryRoot, sourcePath))
  const program = ts.createProgram(sourcePaths, { target: ts.ScriptTarget.ES2022 })
  const apis: Record<string, GeneratorApi> = {}

  for (const generator of generators) {
    const absoluteSourcePath = resolve(repositoryRoot, generator.sourcePath)
    const sourceFile = program.getSourceFile(absoluteSourcePath)
    if (!sourceFile) throw new Error(`Could not load ${generator.sourcePath}`)

    const typeAlias = findTypeAlias(sourceFile, generator.typeName)
    apis[generator.id] = {
      callable: typeMembers(typeAlias.type, sourceFile).some(ts.isCallSignatureDeclaration),
      description: findExportDescription(sourceFile, generator.sourceExportName ?? generator.exportName),
      members: membersFor(program, typeAlias, generator.exportName, generator.examples, sourceFile),
      sourcePath: relative(repositoryRoot, absoluteSourcePath).replaceAll('\\', '/'),
    }
  }

  return apis
}

const apiReference = generate()
const typeDeclarations = `export type GeneratorId = ${generators.map(({ id }) => `'${id}'`).join(' | ')}

export type ApiExample = {
  input: string
  output: string
}

export type ApiSignature = {
  description?: string
  text: string
}

export type ApiOptionField = {
  description?: string
  name: string
  optional: boolean
  type: string
}

export type ApiOptions = {
  fields: readonly ApiOptionField[]
  typeName: string
}

export type ApiMember = {
  example: ApiExample
  name: string
  options?: ApiOptions
  signatures: readonly ApiSignature[]
}

export type GeneratorApi = {
  /** Whether the first member is the generator call itself. */
  callable: boolean
  description?: string
  members: readonly ApiMember[]
  sourcePath: string
}
`
const source = `// This file is generated by scripts/generate-api-reference.ts. Do not edit it directly.\n\n${typeDeclarations}\nexport const generatorApis: Record<GeneratorId, GeneratorApi> = ${JSON.stringify(apiReference, null, 2)} as const\n`

let existingSource: string | undefined
try {
  existingSource = readFileSync(outputPath, 'utf8')
} catch (error) {
  if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
}

if (existingSource !== source) {
  mkdirSync(dirname(outputPath), { recursive: true })
  writeFileSync(outputPath, source)
}
