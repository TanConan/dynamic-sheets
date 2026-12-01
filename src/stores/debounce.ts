export interface Debounced<Result> {
  schedule: () => void;
  flush: () => Result | undefined;
  cancel: () => void;
  isPending: () => boolean;
}

export function debounce<Result>(action: () => Result, delay: number): Debounced<Result> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  function cancel() {
    clearTimeout(timer);
    timer = undefined;
  }

  function run() {
    cancel();
    return action();
  }

  return {
    schedule: () => {
      cancel();
      timer = setTimeout(run, delay);
    },
    flush: () => (timer === undefined ? undefined : run()),
    cancel,
    isPending: () => timer !== undefined,
  };
}
