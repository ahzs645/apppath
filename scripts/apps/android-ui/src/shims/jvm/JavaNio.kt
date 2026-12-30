package java.nio.file

class Path(internal val file: java.io.File)
interface CopyOption
enum class StandardCopyOption : CopyOption { REPLACE_EXISTING, ATOMIC_MOVE }
class AtomicMoveNotSupportedException : java.io.IOException()
object Files { fun move(from: Path, to: Path, vararg options: CopyOption): Path { check(options.size >= 0 && from.file.renameTo(to.file)); return to } }
