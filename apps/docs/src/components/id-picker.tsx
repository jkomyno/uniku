import { useId, useMemo, useState } from 'react'
import { URL_ALPHABET } from 'uniku/nanoid'
import { DEFAULT_GENERATION_OPTIONS, type ColumnKind, type FormatKey, type GenerationOptions } from '@/lib/id-formats'
import { rankFormats, type Missed, type PickRow } from '@/lib/id-picker'
import { generateSamples, sampleBytes, sampleTimestamp } from '@/lib/id-samples'

/**
 * A picker, not a catalogue. The reader states how many IDs they will mint and
 * how fast, and every format is ranked against that number by the collision odds
 * it produces. Below, the format they chose mints real values.
 */

const RISK_BUDGETS = [
  { log10: -6, label: '1 in 10⁶' },
  { log10: -9, label: '1 in 10⁹' },
  { log10: -12, label: '1 in 10¹²' },
  { log10: -15, label: '1 in 10¹⁵' },
] as const

/** Alphabets offered for Nanoid. Every one is a subset of printable ASCII. */
const ALPHABETS = [
  { label: '64', chars: URL_ALPHABET },
  { label: '62', chars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789' },
  { label: '36', chars: '0123456789abcdefghijklmnopqrstuvwxyz' },
  { label: '16', chars: '0123456789abcdef' },
] as const

const COLUMNS = [
  { value: 'any', label: 'Any' },
  { value: 'uuid', label: 'uuid' },
  { value: 'integer', label: 'BIGINT' },
  { value: 'text', label: 'text' },
] as const satisfies readonly { value: ColumnKind | 'any'; label: string }[]

/** Axis span of the capacity chart, in log10 IDs. */
const AXIS_MIN = -4
const AXIS_MAX = 16

function formatCount(value: number): string {
  if (!Number.isFinite(value)) {
    return '∞'
  }
  if (value < 1) {
    return '<1'
  }
  if (value >= 1e15) {
    return `10^${Math.round(Math.log10(value))}`
  }
  if (value >= 1e9) {
    return `${trimZeros(value / 1e9)}B`
  }
  if (value >= 1e6) {
    return `${trimZeros(value / 1e6)}M`
  }
  if (value >= 1e3) {
    return `${trimZeros(value / 1e3)}k`
  }
  return String(Math.round(value))
}

/** Two significant figures without the trailing noise `toPrecision` leaves. */
function trimZeros(value: number): string {
  return String(Number(value.toPrecision(2)))
}

function formatOdds(log10Probability: number): string {
  if (!Number.isFinite(log10Probability)) {
    // No two IDs share a bucket, so a collision has no way to happen.
    return 'impossible'
  }
  if (log10Probability > -0.05) {
    return 'certain'
  }
  if (log10Probability >= -4) {
    return `${trimZeros(10 ** log10Probability * 100)}%`
  }
  return `1 in 10^${-Math.round(log10Probability)}`
}

/** How a column kind is written in the controls and in a row's verdict. */
const COLUMN_LABELS = {
  uuid: 'uuid',
  integer: 'BIGINT',
  text: 'text',
} as const satisfies Record<ColumnKind, string>

/**
 * Why a row does not fit, in the words of the control that rejected it. The first
 * requirement missed wins, so a row shows one reason rather than a list.
 */
function missedLabel(missed: Missed | null): string {
  if (missed === null) {
    return 'fits'
  }
  switch (missed.kind) {
    case 'column':
      return `not ${COLUMN_LABELS[missed.wants]}`
    case 'creation-order':
      return 'no creation order'
    case 'budget':
      return 'over budget'
  }
}

/** Characters and, when uniku can emit bytes, the stored width. Both, so rows compare. */
function formatSize(facts: PickRow['facts']): string {
  const characters = facts.charLengthIsFixed ? `${facts.charLength}c` : `≤${facts.charLength}c`
  return facts.storageBytes > 0 ? `${characters} · ${facts.storageBytes}B` : characters
}

/** Share of the chart axis, clamped to the axis ends. */
function axisShare(log10Value: number): number {
  const share = ((log10Value - AXIS_MIN) / (AXIS_MAX - AXIS_MIN)) * 100
  return Math.max(0, Math.min(100, share))
}

export function IdPicker() {
  const sliderId = useId()
  const [log10TotalIds, setLog10TotalIds] = useState(9)
  const [log10PeakRate, setLog10PeakRate] = useState(4)
  const [log10RiskBudget, setLog10RiskBudget] = useState(-12)
  const [column, setColumn] = useState<ColumnKind | 'any'>('any')
  const [needsCreationOrder, setNeedsCreationOrder] = useState(true)
  const [chosen, setChosen] = useState<FormatKey | null>(null)
  const [options, setOptions] = useState<GenerationOptions>(DEFAULT_GENERATION_OPTIONS)

  const rows = useMemo(
    () =>
      rankFormats({
        demand: { totalIds: 10 ** log10TotalIds, peakRate: 10 ** log10PeakRate },
        column,
        needsCreationOrder,
        log10RiskBudget,
        options,
      }),
    [log10TotalIds, log10PeakRate, column, needsCreationOrder, log10RiskBudget, options],
  )

  const selected = rows.find((row) => row.facts.key === chosen) ?? rows[0]

  return (
    <figure className="id-picker">
      <div className="id-picker-heading">
        <p className="eyebrow">Interactive picker</p>
        <p>
          Set the workload, and every format is ranked by the chance that two of its IDs collide before you stop
          minting.
        </p>
      </div>

      <div className="id-picker-controls">
        <RangeField
          id={`${sliderId}-total`}
          label="IDs total"
          value={formatCount(10 ** log10TotalIds)}
          min={3}
          max={15}
          current={log10TotalIds}
          onChange={setLog10TotalIds}
        />
        <RangeField
          id={`${sliderId}-rate`}
          label="Peak per second"
          value={formatCount(10 ** log10PeakRate)}
          min={0}
          max={7}
          current={log10PeakRate}
          onChange={setLog10PeakRate}
        />

        <div className="id-picker-field">
          <span className="id-picker-label">Collision budget</span>
          <ChoiceGroup
            label="Largest collision probability you accept"
            choices={RISK_BUDGETS.map((budget) => ({
              key: String(budget.log10),
              label: budget.label,
              active: log10RiskBudget === budget.log10,
              onSelect: () => setLog10RiskBudget(budget.log10),
            }))}
          />
        </div>

        <div className="id-picker-field">
          <span className="id-picker-label">Column and order</span>
          <ChoiceGroup
            label="Column the identifier lands in"
            choices={COLUMNS.map((entry) => ({
              key: entry.value,
              label: entry.label,
              active: column === entry.value,
              onSelect: () => setColumn(entry.value),
            }))}
            trailing={{
              key: 'sortable',
              label: 'creation order',
              active: needsCreationOrder,
              onSelect: () => setNeedsCreationOrder(!needsCreationOrder),
            }}
          />
        </div>
      </div>

      <ol className="id-picker-rows">
        {rows.map((row) => (
          <FormatRow
            key={row.facts.key}
            row={row}
            chosen={row === selected}
            log10TotalIds={log10TotalIds}
            onChoose={() => setChosen(row.facts.key)}
          />
        ))}
      </ol>

      <figcaption className="id-picker-caption">
        Each bar ends at the number of IDs that format carries before it spends your budget at{' '}
        {formatCount(10 ** log10PeakRate)}/s. The tick is your {formatCount(10 ** log10TotalIds)}. A green bar crosses
        its tick, an amber one falls short, and a full bar means no two IDs share a clock bucket, so collision cannot
        happen at this rate.
      </figcaption>

      {selected ? <FormatSamples row={selected} options={options} onOptions={setOptions} /> : null}
    </figure>
  )
}

type Choice = {
  readonly key: string
  readonly label: string
  readonly active: boolean
  readonly onSelect: () => void
}

function ChoiceGroup({
  label,
  choices,
  trailing,
}: {
  readonly label: string
  readonly choices: readonly Choice[]
  readonly trailing?: Choice
}) {
  return (
    <div className="id-picker-choices" role="group" aria-label={label}>
      {choices.map((choice) => (
        <button key={choice.key} type="button" aria-pressed={choice.active} onClick={choice.onSelect}>
          {choice.label}
        </button>
      ))}
      {trailing ? (
        <button type="button" className="id-picker-toggle" aria-pressed={trailing.active} onClick={trailing.onSelect}>
          {trailing.active ? '☑' : '☐'} {trailing.label}
        </button>
      ) : null}
    </div>
  )
}

function RangeField({
  id,
  label,
  value,
  min,
  max,
  current,
  onChange,
}: {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly min: number
  readonly max: number
  readonly current: number
  readonly onChange: (value: number) => void
}) {
  return (
    <div className="id-picker-field">
      <label className="id-picker-label" htmlFor={id}>
        {label}
        <span>{value}</span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={1}
        value={current}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  )
}

function FormatRow({
  row,
  chosen,
  log10TotalIds,
  onChoose,
}: {
  readonly row: PickRow
  readonly chosen: boolean
  readonly log10TotalIds: number
  readonly onChoose: () => void
}) {
  const { facts, forecast, log10Capacity, verdict, missed } = row

  return (
    <li>
      <button type="button" aria-pressed={chosen} onClick={onChoose} data-verdict={verdict} className="id-picker-row">
        <span className="id-picker-name">
          {facts.label}
          <small>{missedLabel(missed)}</small>
        </span>
        <span className="id-picker-bar">
          <span style={{ width: `${axisShare(log10Capacity)}%` }} />
          <i style={{ left: `${axisShare(log10TotalIds)}%` }} />
        </span>
        <span className="id-picker-odds">
          {formatOdds(forecast.log10Probability)}
          <small>{formatSize(facts)}</small>
        </span>
      </button>
    </li>
  )
}

/** How far creation order survives into the stored value. */
function orderingLabel(facts: PickRow['facts']): string {
  if (!facts.timeOrdered) {
    return 'unsorted'
  }
  return facts.monotonic ? 'monotonic within a bucket' : 'ordered across buckets'
}

/** Everything about the request that changes what a sample would look like. */
function sampleSignature(key: FormatKey, options: GenerationOptions): string {
  return [key, options.typeidPrefix, options.cuid2Length, options.nanoidSize, options.nanoidAlphabet.length].join('|')
}

function FormatSamples({
  row,
  options,
  onOptions,
}: {
  readonly row: PickRow
  readonly options: GenerationOptions
  readonly onOptions: (next: GenerationOptions) => void
}) {
  const [count, setCount] = useState(3)
  const [issued, setIssued] = useState<{ signature: string; ids: string[] } | null>(null)
  const key = row.facts.key
  const signature = sampleSignature(key, options)

  // Generate only when asked, so switching a knob does not reload the samples.
  const ids = issued?.signature === signature ? issued.ids : []
  const first = ids[0]
  const stamp = first === undefined ? null : sampleTimestamp(key, first)
  const hex = first === undefined ? null : sampleBytes(key, first)

  return (
    <div className="id-picker-samples">
      <div className="id-picker-samples-head">
        <span className="id-picker-label">
          {row.facts.label}
          <span>{Math.round(row.facts.collisionBits)} variable bits</span>
        </span>
        <div className="id-picker-choices">
          <input
            type="range"
            aria-label="Samples to generate"
            min={1}
            max={8}
            step={1}
            value={count}
            onChange={(event) => setCount(Number(event.target.value))}
          />
          <button type="button" onClick={() => setIssued({ signature, ids: generateSamples(key, options, count) })}>
            Generate {count}
          </button>
        </div>
      </div>

      <FormatKnobs keyName={key} options={options} onOptions={onOptions} />

      {ids.length === 0 ? (
        <p className="id-picker-caption">Generate real values to see the shape, the embedded clock, and the bytes.</p>
      ) : (
        <>
          <ul className="id-picker-output">
            {ids.map((id) => (
              <li key={id}>
                <code>{id}</code>
              </li>
            ))}
          </ul>
          <dl className="id-picker-facts">
            <Fact label="Characters" value={`${first ? first.length : 0}`} />
            {row.facts.storageBytes > 0 ? <Fact label="Bytes" value={`${row.facts.storageBytes}`} /> : null}
            <Fact label="Order" value={orderingLabel(row.facts)} />
            {row.facts.timestampPrecision === null ? null : <Fact label="Clock" value={row.facts.timestampPrecision} />}
            {stamp === null ? null : <Fact label="Embedded" value={new Date(stamp).toISOString()} />}
          </dl>
          <p className="id-picker-hex">{hex ?? 'uniku exposes no byte form for this format'}</p>
        </>
      )}
    </div>
  )
}

/** The knobs that move a format's entropy, so the ranking reacts to them. */
function FormatKnobs({
  keyName,
  options,
  onOptions,
}: {
  readonly keyName: FormatKey
  readonly options: GenerationOptions
  readonly onOptions: (next: GenerationOptions) => void
}) {
  if (keyName === 'nanoid') {
    return (
      <div className="id-picker-knobs">
        <RangeField
          id="id-picker-nanoid-size"
          label="Nanoid characters"
          value={String(options.nanoidSize)}
          min={6}
          max={48}
          current={options.nanoidSize}
          onChange={(size) => onOptions({ ...options, nanoidSize: size })}
        />
        <div className="id-picker-field">
          <span className="id-picker-label">Alphabet</span>
          <ChoiceGroup
            label="Nanoid alphabet size"
            choices={ALPHABETS.map((alphabet) => ({
              key: alphabet.label,
              label: alphabet.label,
              active: options.nanoidAlphabet === alphabet.chars,
              onSelect: () => onOptions({ ...options, nanoidAlphabet: alphabet.chars }),
            }))}
          />
        </div>
      </div>
    )
  }

  if (keyName === 'cuid2') {
    return (
      <div className="id-picker-knobs">
        <RangeField
          id="id-picker-cuid2-length"
          label="CUID v2 characters"
          value={String(options.cuid2Length)}
          min={6}
          max={32}
          current={options.cuid2Length}
          onChange={(length) => onOptions({ ...options, cuid2Length: length })}
        />
      </div>
    )
  }

  if (keyName === 'typeid') {
    return (
      <div className="id-picker-knobs">
        <div className="id-picker-field">
          <label className="id-picker-label" htmlFor="id-picker-typeid-prefix">
            TypeID prefix
          </label>
          <input
            id="id-picker-typeid-prefix"
            type="text"
            value={options.typeidPrefix}
            maxLength={63}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => onOptions({ ...options, typeidPrefix: event.target.value })}
          />
        </div>
      </div>
    )
  }

  return null
}

function Fact({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}
