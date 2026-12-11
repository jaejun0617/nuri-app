package com.nuri.ui

import android.graphics.Rect
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.View
import android.view.ViewGroup
import android.widget.HorizontalScrollView
import android.widget.ScrollView
import com.facebook.react.bridge.Arguments
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.ViewGroupManager
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.uimanager.events.Event
import com.facebook.react.uimanager.events.NativeGestureUtil
import com.facebook.react.views.view.ReactViewGroup
import kotlin.math.abs
import kotlin.math.roundToInt

private class ReaderEvent(surface: Int, tag: Int, private val action: String) : Event<ReaderEvent>(surface, tag) {
  override fun getEventName() = "topReaderAction"
  override fun canCoalesce() = false
  public override fun getEventData() = Arguments.createMap().apply { putString("action", action) }
}

internal class MemoryReader(private val ctx: ThemedReactContext) : ReactViewGroup(ctx) {
  var browse = false
  private var startRawX = 0f
  private val motionEnabled: Boolean get() = android.provider.Settings.Global.getFloat(
    ctx.contentResolver, android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f
  private var follow = false

  private fun settle(duration: Long) {
    animate().cancel()
    if (!motionEnabled) { translationX = 0f; return }
    animate().translationX(0f).setDuration(duration)
      .setInterpolator(android.view.animation.DecelerateInterpolator()).start()
  }

  fun arrive(direction: String?) {
    if (direction == null || !motionEnabled) return
    translationX = (if (direction == "next") -32f else 32f) * density
    settle(180L)
  }
  private val density = resources.displayMetrics.density
  private var scale = 1f
  private var dx = 0f
  private var dy = 0f
  private var downX = 0f
  private var downY = 0f
  private var lastX = 0f
  private var lastY = 0f
  private var taken = false
  private var candidate = false
  private var multiple = false
  private var vertical: ScrollView? = null
  private var focalX = 0f
  private var focalY = 0f
  private fun emit(action: String) {
    UIManagerHelper.getEventDispatcherForReactTag(ctx, id)?.dispatchEvent(ReaderEvent(UIManagerHelper.getSurfaceId(this), id, action))
  }
  private fun scroll(v: View?): ScrollView? {
    if (v is ScrollView) return v
    if (v is ViewGroup) for (i in 0 until v.childCount) scroll(v.getChildAt(i))?.let { return it }
    return null
  }
  private fun overPhoto(v: View?, x: Int, y: Int): Boolean {
    if (v == null || !v.isShown) return false
    if (v is HorizontalScrollView) return Rect().let { v.getGlobalVisibleRect(it) && it.contains(x,y) }
    if (v is ViewGroup) for (i in 0 until v.childCount) if (overPhoto(v.getChildAt(i),x,y)) return true
    return false
  }
  // Keep Android's real scroll position in step with the scaled document. The residual
  // translation exposes the very bottom of the last viewport without scaling layout height.
  private fun position(x: Float, y: Float) {
    val child = getChildAt(0) ?: return
    val scroller = vertical ?: scroll(child)?.also { vertical = it } ?: return
    val content = maxOf(height, scroller.getChildAt(0)?.height ?: height)
    dx = x.coerceIn(0f, maxOf(0f,width*(scale-1)))
    dy = y.coerceIn(0f, maxOf(0f,content*scale-height))
    scroller.scrollTo(0,(dy/scale).roundToInt())
    child.pivotX=0f; child.pivotY=0f
    child.scaleX=scale; child.scaleY=scale
    child.translationX= -dx
    child.translationY= if (scale == 1f) 0f else scroller.scrollY*scale-dy
  }
  private fun zoom(target: Float, oldX: Float, oldY: Float, x: Float, y: Float) {
    val old=scale
    if (old == 1f) dy=(vertical?.scrollY ?: 0).toFloat()
    scale=target.coerceIn(1f,2.5f)
    position((dx+oldX)*scale/old-x,(dy+oldY)*scale/old-y)
    if ((old==1f)!=(scale==1f)) emit(if(scale==1f) "normal" else "zoomed")
  }
  private val detector=ScaleGestureDetector(ctx,object: ScaleGestureDetector.SimpleOnScaleGestureListener() {
    override fun onScaleBegin(d: ScaleGestureDetector): Boolean {
      focalX=d.focusX; focalY=d.focusY
      return true
    }
    override fun onScale(d: ScaleGestureDetector): Boolean {
      zoom(scale*d.scaleFactor,focalX,focalY,d.focusX,d.focusY)
      focalX=d.focusX; focalY=d.focusY
      return true
    }
  }).apply { isQuickScaleEnabled=false }
  private fun take(ev: MotionEvent) {
    if (taken) return
    taken=true
    val cancel=MotionEvent.obtain(ev)
    cancel.action=MotionEvent.ACTION_CANCEL
    super.dispatchTouchEvent(cancel)
    cancel.recycle()
    NativeGestureUtil.notifyNativeGestureStarted(this,ev)
    parent?.requestDisallowInterceptTouchEvent(true)
  }
  override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
    val x=ev.x; val y=ev.y
    val travel = ev.rawX - startRawX
    when(ev.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        vertical=scroll(getChildAt(0))
        animate().cancel(); translationX=0f; startRawX=ev.rawX; follow=motionEnabled
        downX=x; downY=y; lastX=x; lastY=y; taken=false; multiple=false
        candidate=browse && scale==1f && x>24*density && x<width-24*density && !overPhoto(getChildAt(0),ev.rawX.toInt(),ev.rawY.toInt())
        if(scale>1f) take(ev)
      }
      MotionEvent.ACTION_POINTER_DOWN -> { multiple=true; candidate=false; translationX=0f; take(ev) }
      MotionEvent.ACTION_MOVE -> {
        val verticalTravel = abs(y-downY)
        if (!taken && verticalTravel >= 10*density && verticalTravel >= abs(travel)) candidate=false
        if (candidate && abs(travel)>=10*density && abs(travel)>=1.5f*verticalTravel) take(ev)
        if (taken && candidate && follow) translationX=(travel*.65f).coerceIn(-56*density,56*density)
        if(taken && scale>1f && ev.pointerCount==1) position(dx+lastX-x,dy+lastY-y)
      }
    }
    detector.onTouchEvent(ev)
    if(ev.actionMasked==MotionEvent.ACTION_POINTER_UP && ev.pointerCount==2) {
      val i=1-ev.actionIndex; lastX=ev.getX(i); lastY=ev.getY(i)
    } else { lastX=x; lastY=y }
    if(taken && (ev.actionMasked==MotionEvent.ACTION_CANCEL || ev.actionMasked==MotionEvent.ACTION_UP)) {
      val shouldMove=ev.actionMasked==MotionEvent.ACTION_UP && candidate && !multiple && abs(travel)>=48*density && abs(travel)>=1.5f*abs(y-downY)
      if (translationX != 0f) settle(140L)
      if (multiple && scale > 1f && scale < 1.04f) {
        vertical = scroll(getChildAt(0))
        val centerX = width * .5f
        val centerY = height * .5f
        zoom(1f, centerX, centerY, centerX, centerY)
      }
      taken=false; candidate=false
      NativeGestureUtil.notifyNativeGestureEnded(this,ev)
      parent?.requestDisallowInterceptTouchEvent(false)
      if(shouldMove) emit(if(travel<0f) "previous" else "next")
      return true
    }
    return if(taken) true else super.dispatchTouchEvent(ev)
  }
}

internal class MemoryReaderManager : ViewGroupManager<MemoryReader>() {
  override fun getName() = "NuriMemoryReader"
  override fun createViewInstance(context: ThemedReactContext) = MemoryReader(context)
  @ReactProp(name="browse") fun browse(v: MemoryReader, value: Boolean) { v.browse=value }
  @ReactProp(name="arrival") fun arrive(v: MemoryReader, direction: String?) { v.arrive(direction) }
  override fun getExportedCustomDirectEventTypeConstants(): MutableMap<String,Any> =
    mutableMapOf("topReaderAction" to mapOf("registrationName" to "onReaderAction"))
}
