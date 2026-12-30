package androidx.activity.result.contract
import android.net.Uri
abstract class ActivityResultContract<I, O>
object ActivityResultContracts {
    class CreateDocument(@Suppress("UNUSED_PARAMETER") mime: String) : ActivityResultContract<String, Uri?>()
    class OpenDocument : ActivityResultContract<Array<String>, Uri?>()
    class GetContent : ActivityResultContract<String, Uri?>()
    class PickVisualMedia : ActivityResultContract<Any, Uri?>()
    class TakePicturePreview : ActivityResultContract<Unit?, Any?>()
    class RequestPermission : ActivityResultContract<String, Boolean>()
}
