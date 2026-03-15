const mongoose = require("mongoose");

const apiKeySchema = new mongoose.Schema({
    companyName: String,
    apiKey: String,
    createdAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model("ApiKey", apiKeySchema);