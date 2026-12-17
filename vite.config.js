export default {
  base: "/ne_bit_ne_krashen/",
  server: {
    fs: { deny: ["**/.git/**", "**/*.md", ".env", ".env.*", "*.{crt,pem}"] },
  },
};
