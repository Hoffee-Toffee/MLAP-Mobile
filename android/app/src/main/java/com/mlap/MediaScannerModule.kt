package com.mlap

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadataRetriever
import android.provider.MediaStore
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableNativeArray
import com.facebook.react.bridge.WritableNativeMap
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.Executors

/**
 * Reads the device's music library from MediaStore's audio table.
 *
 * Previously this queried MediaStore.Files with a folder-name filter ("Download",
 * "Music", "Documents" — case-sensitive), which missed music elsewhere and
 * included .mp4/.3gp videos. MediaStore.Audio with IS_MUSIC covers every audio
 * file Android considers music (not ringtones, alarms, notifications or recordings).
 */
class MediaScannerModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

  private val artExecutor = Executors.newSingleThreadExecutor()

  override fun getName(): String = "MediaScanner"

  /** MediaStore's placeholder for a missing tag. */
  private fun clean(value: String?): String? =
    value?.takeIf { it.isNotBlank() && it != MediaStore.UNKNOWN_STRING }

  @ReactMethod
  fun getAll(promise: Promise) {
    try {
      val resolver = reactApplicationContext.contentResolver
      val projection = arrayOf(
        MediaStore.Audio.Media._ID,
        MediaStore.Audio.Media.TITLE,
        MediaStore.Audio.Media.ARTIST,
        MediaStore.Audio.Media.ALBUM,
        MediaStore.Audio.Media.ALBUM_ID,
        MediaStore.Audio.Media.DURATION,
        MediaStore.Audio.Media.TRACK,
        MediaStore.Audio.Media.YEAR,
        MediaStore.Audio.Media.DATA,
      )
      val selection = "${MediaStore.Audio.Media.IS_MUSIC} != 0"
      val arr = WritableNativeArray()
      resolver.query(
        MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, projection, selection, null,
        "${MediaStore.Audio.Media.TITLE} COLLATE NOCASE ASC",
      )?.use { c ->
        val idIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
        val titleIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE)
        val artistIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST)
        val albumIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM)
        val albumIdIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM_ID)
        val durationIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)
        val trackIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media.TRACK)
        val yearIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media.YEAR)
        val dataIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media.DATA)
        while (c.moveToNext()) {
          val path = c.getString(dataIdx) ?: continue
          val map = WritableNativeMap()
          map.putString("id", c.getLong(idIdx).toString())
          map.putString("path", path)
          map.putString("title", clean(c.getString(titleIdx)) ?: File(path).nameWithoutExtension)
          map.putString("artist", clean(c.getString(artistIdx)))
          var album = clean(c.getString(albumIdx))
          // With no album tag, MediaStore uses the parent folder's name as the album.
          if (album != null && album == File(path).parentFile?.name) album = null
          map.putString("album", album)
          map.putString("albumId", c.getLong(albumIdIdx).toString())
          map.putDouble("duration", c.getLong(durationIdx).toDouble())
          // TRACK is disc * 1000 + track number.
          val track = c.getInt(trackIdx)
          if (track > 0) {
            map.putInt("trackNumber", track % 1000)
            if (track >= 1000) map.putInt("discNumber", track / 1000)
          }
          val year = c.getInt(yearIdx)
          if (year > 0) map.putInt("year", year)
          arr.pushMap(map)
        }
      }
      promise.resolve(arr)
    } catch (e: Exception) {
      promise.reject("ERR_MEDIA_SCAN", e.message, e)
    }
  }

  /**
   * Extracts a track's embedded artwork to a cached JPEG (one per album) and
   * resolves with its file path, or null if the file has no artwork.
   */
  @ReactMethod
  fun getArtwork(path: String, cacheKey: String, promise: Promise) {
    artExecutor.execute {
      try {
        val dir = File(reactApplicationContext.cacheDir, "artwork").apply { mkdirs() }
        val safeKey = cacheKey.replace(Regex("[^A-Za-z0-9_-]"), "_")
        val out = File(dir, "$safeKey.jpg")
        val none = File(dir, "$safeKey.none")
        when {
          out.exists() -> promise.resolve(out.absolutePath)
          none.exists() -> promise.resolve(null)
          else -> {
            val retriever = MediaMetadataRetriever()
            val bytes = try {
              retriever.setDataSource(path)
              retriever.embeddedPicture
            } finally {
              retriever.release()
            }
            val bitmap = bytes?.let { BitmapFactory.decodeByteArray(it, 0, it.size) }
            if (bitmap == null) {
              none.createNewFile()
              promise.resolve(null)
            } else {
              val scaled = scaleDown(bitmap, 512)
              FileOutputStream(out).use { scaled.compress(Bitmap.CompressFormat.JPEG, 88, it) }
              promise.resolve(out.absolutePath)
            }
          }
        }
      } catch (e: Exception) {
        promise.resolve(null)
      }
    }
  }

  private fun scaleDown(bitmap: Bitmap, maxSize: Int): Bitmap {
    val largest = maxOf(bitmap.width, bitmap.height)
    if (largest <= maxSize) return bitmap
    val ratio = maxSize.toFloat() / largest
    return Bitmap.createScaledBitmap(bitmap, (bitmap.width * ratio).toInt(), (bitmap.height * ratio).toInt(), true)
  }
}
