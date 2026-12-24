import { render } from "@solidjs/testing-library";
import { createStore, flush, OBSERVE } from "solid-js";
import { expect, test, vi } from "vitest";

const [machine, setMachine] = createStore({ pressure: 0 });
function Stuck() {
  const { pressure } = machine;
  return <p>{pressure}</p>;
}

test("Solid's warnings can be seen", () => {
  expect(OBSERVE).toBeDefined();
});

// `fails` turns it around: this passes because test-setup.ts makes it fail.
test.fails("a value on screen that will never update fails the test", () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const { container } = render(() => <Stuck />);
  setMachine((m) => {
    m.pressure = 9;
  });
  flush();
  expect(container).toHaveTextContent("0");
  expect(vi.mocked(console.warn)).toHaveBeenCalledOnce();
});
