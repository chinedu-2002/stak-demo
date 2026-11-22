package com.stak.demo.ui.live

/**
 * A small JSON reader for the tests only: it builds the same JsonObj values the app's JsonTree builds from org.json,
 * which is a stub on the JVM (design 10.4). Integers come back as Long, decimals as Double. It ships in no build.
 */
internal object TestJson {
	fun parse(text: String): Any? {
		val reader = Reader(text)
		val value = reader.value()
		reader.skipSpace()
		require(reader.atEnd()) { "trailing text at ${reader.pos}" }
		return value
	}

	fun obj(text: String): JsonObj = parse(text) as JsonObj

	private class Reader(val s: String) {
		var pos = 0

		fun atEnd(): Boolean = pos >= s.length

		fun skipSpace() {
			while (pos < s.length && s[pos].isWhitespace()) pos++
		}

		fun value(): Any? {
			skipSpace()
			require(pos < s.length) { "unexpected end" }
			return when (s[pos]) {
				'{' -> obj()
				'[' -> array()
				'"' -> string()
				't' -> literal("true", true)
				'f' -> literal("false", false)
				'n' -> literal("null", null)
				else -> number()
			}
		}

		private fun obj(): JsonObj {
			expect('{')
			val fields = LinkedHashMap<String, Any?>()
			skipSpace()
			if (s[pos] == '}') {
				pos++
				return JsonObj(fields)
			}
			while (true) {
				skipSpace()
				val key = string()
				skipSpace()
				expect(':')
				fields[key] = value()
				skipSpace()
				if (s[pos] == ',') {
					pos++
					continue
				}
				expect('}')
				return JsonObj(fields)
			}
		}

		private fun array(): List<Any?> {
			expect('[')
			val items = mutableListOf<Any?>()
			skipSpace()
			if (s[pos] == ']') {
				pos++
				return items
			}
			while (true) {
				items += value()
				skipSpace()
				if (s[pos] == ',') {
					pos++
					continue
				}
				expect(']')
				return items
			}
		}

		private fun string(): String {
			expect('"')
			val out = StringBuilder()
			while (true) {
				val c = s[pos++]
				when (c) {
					'"' -> return out.toString()
					'\\' -> {
						when (val e = s[pos++]) {
							'"' -> out.append('"')
							'\\' -> out.append('\\')
							'/' -> out.append('/')
							'b' -> out.append('\b')
							'f' -> out.append('\u000C')
							'n' -> out.append('\n')
							'r' -> out.append('\r')
							't' -> out.append('\t')
							'u' -> {
								out.append(s.substring(pos, pos + 4).toInt(16).toChar())
								pos += 4
							}
							else -> error("bad escape \\$e at $pos")
						}
					}
					else -> out.append(c)
				}
			}
		}

		private fun literal(word: String, value: Any?): Any? {
			require(s.startsWith(word, pos)) { "expected $word at $pos" }
			pos += word.length
			return value
		}

		private fun number(): Any {
			val start = pos
			while (pos < s.length && (s[pos].isDigit() || s[pos] in "+-.eE")) pos++
			val text = s.substring(start, pos)
			require(text.isNotEmpty()) { "unexpected '${s[start]}' at $start" }
			return if (text.any { it in ".eE" }) text.toDouble() else text.toLong()
		}

		private fun expect(c: Char) {
			require(pos < s.length && s[pos] == c) { "expected '$c' at $pos" }
			pos++
		}
	}
}
