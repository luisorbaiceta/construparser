export default [
    {
        ignores: ["node_modules/", "mock/", "result.json", "coverage/"],
        languageOptions: {
            ecmaVersion: 2022,
            sourceType: "module"
        },
        rules: {
            "no-unused-vars": "warn",
            "no-console": "off",
            "semi": ["error", "always"]
        }
    }
];
