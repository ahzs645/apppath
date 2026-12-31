package dev.apppath.counter

import android.app.Activity
import android.content.res.ColorStateList
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

// Edit this title while the app runs. Compare both numbers after a save.
private const val heading = "Card counter"

class MainActivity : Activity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val storage = getSharedPreferences("collection", MODE_PRIVATE)
        var total = storage.getInt("total", 0)
        var session = 0
        val ink = Color.rgb(15, 40, 56)
        val accent = Color.rgb(0, 105, 91)
        fun dp(size: Int) = (size * resources.displayMetrics.density).toInt()
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(28), dp(44), dp(28), dp(44))
        }
        fun line(label: String, size: Float, color: Int = ink) = TextView(this).apply {
            text = label
            textSize = size
            setTextColor(color)
            setPadding(0, dp(5), 0, dp(5))
            column.addView(this)
        }
        line("APPPATH   /   KOTLIN", 13f, accent).letterSpacing = 0.1f
        line(heading, 32f).setTypeface(null, android.graphics.Typeface.BOLD)
        line("Saved in this collection", 16f).setPadding(0, dp(32), 0, 0)
        val saved = line("", 48f, accent)
        val recent = line("", 17f)
        fun draw() {
            saved.text = total.toString()
            recent.text = "Since launch: $session"
        }
        val add = Button(this).apply {
            text = "Add a card"
            isAllCaps = false
            textSize = 18f
            backgroundTintList = ColorStateList.valueOf(accent)
            setTextColor(Color.WHITE)
            setOnClickListener {
                total++
                session++
                storage.edit().putInt("total", total).apply()
                draw()
            }
        }
        column.addView(add, LinearLayout.LayoutParams(-1, dp(60)).apply { topMargin = dp(24) })
        draw()
        setContentView(ScrollView(this).apply {
            isFillViewport = true
            setBackgroundColor(Color.rgb(246, 250, 249))
            addView(column)
        })
    }
}
