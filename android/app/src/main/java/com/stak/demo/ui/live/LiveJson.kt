package com.stak.demo.ui.live

/**
 * A JSON object as plain Kotlin values (shared league, 2026-11-16), so the league's and Firebase's answers are read
 * by pure code that the JVM unit tests run as it is: org.json is only a stub there (design 10.4). A value is a
 * JsonObj, a List<Any?>, a String, a Boolean, a Number or null. JsonTree builds it from org.json in the app; the
 * tests build it from the design's own examples. Mirrors the Codable models of ios Live/LeagueApi.swift.
 */
internal class JsonObj(val fields: Map<String, Any?>) {
	fun has(name: String): Boolean = fields.containsKey(name)

	fun obj(name: String): JsonObj? = fields[name] as? JsonObj

	fun list(name: String): List<Any?> = (fields[name] as? List<*>)?.toList() ?: emptyList()

	/** The array's objects in order; anything else in it is skipped. */
	fun objects(name: String): List<JsonObj> = list(name).filterIsInstance<JsonObj>()

	/** A string field, trimmed; null when it is missing, JSON null or not a string. */
	fun str(name: String): String? = (fields[name] as? String)?.trim()

	/** A string field, "" for anything else. */
	fun text(name: String): String = str(name).orEmpty()

	/** A finite number; null when it is missing, JSON null or not a number. */
	fun num(name: String): Double? = (fields[name] as? Number)?.toDouble()?.takeIf { it.isFinite() }

	/** A whole number (a rank, a count); null when it is missing or not a number. */
	fun int(name: String): Int? = num(name)?.let { Math.round(it).toInt() }

	fun bool(name: String): Boolean? = fields[name] as? Boolean
}

/** org.json's tree as JsonObj values: the app's one reader of an answer body. Not reached by the JVM tests. */
internal object JsonTree {
	/** The parsed body; null when it is not JSON. */
	fun parse(text: String?): Any? {
		if (text.isNullOrBlank()) return null
		return try {
			convert(org.json.JSONTokener(text).nextValue())
		} catch (e: org.json.JSONException) {
			null
		}
	}

	/** The body when it is a JSON object, else null. */
	fun obj(text: String?): JsonObj? = parse(text) as? JsonObj

	private fun convert(value: Any?): Any? = when (value) {
		null -> null
		org.json.JSONObject.NULL -> null
		is org.json.JSONObject -> {
			val fields = LinkedHashMap<String, Any?>()
			value.keys().forEach { key -> fields[key] = convert(value.opt(key)) }
			JsonObj(fields)
		}
		is org.json.JSONArray -> List(value.length()) { i -> convert(value.opt(i)) }
		else -> value
	}
}

/**
 * JsonObj values back to JSON text: the league's offline copies (League keeps GET /me with each order folded in,
 * design 9.13) and the request bodies. Pure, so the JVM tests check it against their own parser.
 */
internal object JsonWriter {
	fun write(value: Any?): String = StringBuilder().also { append(it, value) }.toString()

	private fun append(out: StringBuilder, value: Any?) {
		when (value) {
			null -> out.append("null")
			is JsonObj -> {
				out.append('{')
				var first = true
				for ((key, item) in value.fields) {
					if (!first) out.append(',')
					first = false
					string(out, key)
					out.append(':')
					append(out, item)
				}
				out.append('}')
			}
			is Map<*, *> -> {
				out.append('{')
				var first = true
				for ((key, item) in value) {
					if (!first) out.append(',')
					first = false
					string(out, key.toString())
					out.append(':')
					append(out, item)
				}
				out.append('}')
			}
			is List<*> -> {
				out.append('[')
				value.forEachIndexed { i, item ->
					if (i > 0) out.append(',')
					append(out, item)
				}
				out.append(']')
			}
			is String -> string(out, value)
			is Boolean -> out.append(value.toString())
			// JSON has no NaN or infinity: such a number is written as null.
			is Double -> out.append(if (value.isFinite()) value.toString() else "null")
			is Float -> out.append(if (value.isFinite()) value.toString() else "null")
			is Number -> out.append(value.toString())
			else -> string(out, value.toString())
		}
	}

	private fun string(out: StringBuilder, text: String) {
		out.append('"')
		for (c in text) {
			when (c) {
				'"' -> out.append("\\\"")
				'\\' -> out.append("\\\\")
				'\n' -> out.append("\\n")
				'\r' -> out.append("\\r")
				'\t' -> out.append("\\t")
				'\b' -> out.append("\\b")
				'\u000C' -> out.append("\\f")
				else -> if (c < ' ') out.append(String.format(java.util.Locale.US, "\\u%04x", c.code)) else out.append(c)
			}
		}
		out.append('"')
	}
}
