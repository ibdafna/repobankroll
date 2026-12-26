import { expect, test } from "bun:test";
import { elsewhere } from "../src/home";

test("other names for the site lead to its own, and nothing loops", () => {
  const to = (u: string) => elsewhere(new URL(u), "https://repobankroll.com");
  expect(to("http://www.repobankroll.com/a/b?front=2")).toBe("https://repobankroll.com/a/b?front=2");
  expect(to("http://repobankroll.fly.dev/")).toBe("https://repobankroll.com/");
  expect(to("http://www.repobankroll.com//evil.example/x")).toBe("https://repobankroll.com//evil.example/x");
  for (const u of ["http://repobankroll.com/", "http://REPOBANKROLL.com/", "http://repobankroll.com:443/", "http://172.19.3.2:8080/", "http://[fdaa:1::3]:8080/", "http://localhost:3000/"]) expect([u, to(u)]).toEqual([u, null]);
  expect(elsewhere(new URL("http://localhost:3000/"), undefined)).toBeNull();
});
