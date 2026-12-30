// Stands in for the factory that builds TCGer's Retrofit client.
package com.ahmadjalil.tcger.data.remote
class RemoteServiceFactory { fun create(@Suppress("UNUSED_PARAMETER") rawUrl: String): TCGerApi = throw java.io.IOException("This preview has no server.") }
