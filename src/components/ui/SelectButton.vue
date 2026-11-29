<template>
  <button type="button" class="select-button">
    <selectedcontent class="select-button__content" />
  </button>
</template>

<style lang="scss" scoped>
// Rendered as the first child of a base-select <select>; lives in its own component because Vue's
// template nesting check does not know about customizable selects yet.
.select-button {
  @include flex(row, flex-start, center);
  flex: 1;
  min-width: 0;
}

// The content fills the button and aligns itself like the button: Safari stretches <selectedcontent> over the whole
// button, so aligning only the button's children never moves the text there.
.select-button__content {
  @include flex(row, flex-start, center, var(--space-sm));
  @include truncate;
  flex: 1;
  min-width: 0;
  justify-content: inherit;
}
</style>
