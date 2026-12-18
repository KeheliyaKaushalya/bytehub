import { readdirSync } from "node:fs";
export default {
  build: {
    rolldownOptions: {
      input: readdirSync(".").filter((file) => file.endsWith(".html")),
    },
  },
};
