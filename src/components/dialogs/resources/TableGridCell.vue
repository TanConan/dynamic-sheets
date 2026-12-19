<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ScriptInput from "@/components/sheet/ScriptInput.vue";
import ResourcePreviewIcon from "@/components/ui/ResourcePreviewIcon.vue";
import type { DraftColumn, DraftRow } from "@/model/table-draft";
import { isReferenceColumnType } from "@/script";
import type { CompletionPreview } from "@/script/completion";
import { useTableStore } from "@/stores/table-store";

export interface CellCompletion {
  listId: string;
  expanded: boolean;
  activeId?: string;
}

const props = defineProps<{
  row: DraftRow;
  column: DraftColumn;
  label: string;
  preview?: CompletionPreview;
  completion?: CellCompletion;
}>();

const { t } = useI18n();
const tables = useTableStore();

const text = computed(() => tables.textOf(props.row, props.column));
const problem = computed(() => tables.problemOf(props.row, props.column));
const isReference = computed(() => isReferenceColumnType(props.column.type));
const message = computed(() =>
  problem.value === undefined
    ? undefined
    : t(`editTableDialog.cellProblems.${problem.value}`, { type: t(`editColumnDialog.types.${props.column.type}`), key: text.value ?? "" }),
);
function input(event: Event) {
  tables.setCell(props.row.id, props.column.id, (event.target as HTMLInputElement).value);
}

function toggle() {
  tables.setCell(props.row.id, props.column.id, text.value === "true" ? "false" : "true");
}
</script>

<template>
  <td class="table-grid-cell" :class="{ 'table-grid-cell--invalid': problem }">
    <input
      v-if="column.type === 'boolean'"
      type="checkbox"
      class="table-grid-cell__checkbox"
      :checked="text === 'true'"
      :indeterminate="text === null"
      :aria-label="label"
      :aria-invalid="problem !== undefined"
      :title="message"
      data-cell
      @change="toggle"
    />
    <ScriptInput
      v-else-if="column.type === 'template'"
      class="table-grid-cell__script"
      mode="template"
      allow-declarations
      :declares-variables="false"
      multiline
      blocks
      :model-value="text ?? ''"
      :control-attrs="{ 'aria-label': label, 'data-cell': true }"
      @update:model-value="(value) => tables.setCell(row.id, column.id, value)"
      @blur="tables.commitCell(row.id, column.id)"
    />
    <span v-else class="table-grid-cell__field">
      <ResourcePreviewIcon v-if="preview" class="table-grid-cell__preview" :preview="preview" />
      <input
        class="table-grid-cell__input"
        :class="{ 'table-grid-cell__input--code': isReference, 'table-grid-cell__input--number': column.type === 'number' }"
        :value="text ?? ''"
        :placeholder="text === null ? '—' : undefined"
        autocomplete="off"
        :spellcheck="column.type === 'text'"
        :aria-label="label"
        :aria-invalid="problem !== undefined"
        :title="message"
        :role="completion ? 'combobox' : undefined"
        :aria-autocomplete="completion ? 'list' : undefined"
        :aria-controls="completion?.listId"
        :aria-expanded="completion?.expanded"
        :aria-activedescendant="completion?.activeId"
        data-cell
        @input="input"
        @change="tables.commitCell(row.id, column.id)"
      />
    </span>
  </td>
</template>

<style lang="scss" scoped>
// One cell of the table grid (the grid draws the lines between its cells): a plain text field (numbers, text, keys of
// resources with a preview of the resource) or a checkbox for Yes/No – indeterminate while the cell is empty. An empty
// cell shows a muted dash. A value that does not fit the column's type (or names an unknown resource) is marked; its
// message is the tooltip. A cell of a dragged row or column lights up with it (`--reorder-fill`).
.table-grid-cell {
  --table-grid-cell-fill: var(--reorder-fill, var(--color-surface));

  padding: 0;
  background: var(--table-grid-cell-fill);

  &--invalid {
    background: color-mix(in srgb, var(--color-danger) 10%, var(--table-grid-cell-fill));
  }
}

.table-grid-cell__field {
  @include flex(row, flex-start, center, var(--space-2xs));
  padding-inline-start: var(--space-xs);
}

// A template cell is a script field of its own, as wide as a few words and growing with its lines.
.table-grid-cell__script {
  --script-editor-padding: var(--space-xs);

  min-width: 12rem;
  font-size: var(--font-size-sm);
}

.table-grid-cell:has(.table-grid-cell__script :focus-visible) {
  @include focus-ring(-2px);
}

.table-grid-cell__preview {
  flex-shrink: 0;
}

.table-grid-cell__input {
  width: 100%;
  min-width: 6rem;
  padding: var(--space-xs) var(--space-xs) var(--space-xs) 0;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: var(--font-size-sm);

  &::placeholder {
    color: var(--color-text-muted);
  }

  // A long press on a cell that is not being edited opens the grid's context menu; without this, iOS would start its
  // own text selection instead and cancel the press.
  &:not(:focus) {
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }

  &:focus-visible {
    outline: none;
  }

  &--code {
    font-family: var(--font-family-mono);
  }

  &--number {
    font-variant-numeric: tabular-nums;
    text-align: end;
  }
}

// The focused cell is framed inside its borders, so the scrolling grid never clips the ring.
.table-grid-cell:has(.table-grid-cell__input:focus-visible) {
  @include focus-ring(-2px);
}

.table-grid-cell__checkbox {
  --checkbox-size: 1.125rem;

  @include checkbox-box;
  display: block;
  margin: var(--space-xs) auto;

  &:focus-visible {
    @include focus-ring;
  }
}

.table-grid-cell--invalid .table-grid-cell__checkbox {
  border-color: var(--color-danger);
}
</style>
