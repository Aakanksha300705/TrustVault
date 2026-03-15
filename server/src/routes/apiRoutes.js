const express = require("express");
const router = express.Router();
const crypto = require("crypto");

const ApiKey = require("../models/apiKeyModel");

router.post("/generate-key", async (req,res)=>{

    const companyName = req.body.companyName;

    const apiKey = crypto.randomBytes(32).toString("hex");

    const newKey = new ApiKey({
        companyName,
        apiKey
    });

    await newKey.save();

    res.json({
        message:"API key generated",
        apiKey
    });

});

module.exports = router;