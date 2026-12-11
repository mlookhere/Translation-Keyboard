package com.example.translatekeyboard.ime

import android.content.Context
import com.example.translatekeyboard.core.PinyinCandidateProvider
import com.example.translatekeyboard.core.PinyinLexicon

class AssetPinyinCandidateProvider(context: Context) : PinyinCandidateProvider {
    private val appContext = context.applicationContext
    private val lexicon by lazy {
        PinyinLexicon(appContext.assets.open("pinyin_lexicon.tsv").bufferedReader().useLines { it.toList() })
    }

    override fun candidates(pinyin: String): List<String> = lexicon.candidates(pinyin)
}
