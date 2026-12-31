// Stand-ins for a part of Swift that Xcode's compiler hides. Only for setup.sh mac, where
// nothing runs. The browser's build has the real ones.
struct _EachFieldOptions: OptionSet { let rawValue: Int }
enum _MetadataKind { case `struct` }
func _forEachFieldWithKeyPath<R>(of type: R.Type, options: _EachFieldOptions, body: (UnsafePointer<CChar>, PartialKeyPath<R>) -> Bool) -> Bool { true }
func _forEachField(of type: Any.Type, options: _EachFieldOptions, body: (UnsafePointer<CChar>, Int, Any.Type, _MetadataKind) -> Bool) -> Bool { true }
