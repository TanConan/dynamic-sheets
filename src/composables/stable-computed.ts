import { computed, type ComputedRef } from "vue";

import { sameData } from "@/script/same-data";

type FlatRecord = Readonly<Record<string, string | number | boolean | undefined>>;

function sameEntries(first: FlatRecord, second: FlatRecord) {
  const keys = Object.keys(first);
  return keys.length === Object.keys(second).length && keys.every((key) => first[key] === second[key]);
}

function sameMembers<Member>(first: ReadonlySet<Member>, second: ReadonlySet<Member>) {
  return first.size === second.size && [...first].every((member) => second.has(member));
}

function stableComputed<Value>(getter: () => Value, isSame: (previous: Value, next: Value) => boolean): ComputedRef<Value> {
  return computed((previous?: Value) => {
    const next = getter();
    return previous !== undefined && isSame(previous, next) ? previous : next;
  });
}

export function stableRecord<Entries extends FlatRecord>(getter: () => Entries): ComputedRef<Entries> {
  return stableComputed(getter, sameEntries);
}

export function stableData<Value>(getter: () => Value): ComputedRef<Value> {
  return stableComputed(getter, sameData);
}

export function stableSet<Member>(getter: () => ReadonlySet<Member>): ComputedRef<ReadonlySet<Member>> {
  return stableComputed(getter, sameMembers);
}

export function stableLookup<Key, Entry>(entries: () => ReadonlyMap<Key, Entry>): (key: Key) => Entry | undefined {
  const keys = stableSet(() => new Set(entries().keys()));
  const lookups = computed(() => new Map([...keys.value].map((key) => [key, stableData(() => entries().get(key))])));
  return (key) => lookups.value.get(key)?.value;
}
