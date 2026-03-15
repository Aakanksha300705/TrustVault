const ApiKey = require("../models/apiKeyModel");

async function verifyApiKey(req, res, next){

    const key = req.headers["x-api-key"];

    if(!key){
        return res.status(403).json({message:"API key missing"});
    }

    const validKey = await ApiKey.findOne({apiKey:key});

    if(!validKey){
        return res.status(403).json({message:"Invalid API key"});
    }

    next();
}

module.exports = verifyApiKey;