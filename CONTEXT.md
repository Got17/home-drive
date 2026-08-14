# Home Drive

Home Drive is a private file library for a household of no more than two people. It provides durable personal file storage through a Drive-like experience without aiming to reproduce every Google Drive capability.

## Language

**Home Drive**:
The private file library shared by the household's members.
_Avoid_: Personal Google Drive, cloud

**Member**:
One of at most two people permitted to access Home Drive. Each Member has their own identity even when storage is shared.
_Avoid_: Customer, tenant

**Household Owner**:
The Member responsible for admitting and administering the other Member. This authority does not include access to the other Member's Personal Library.
_Avoid_: Superuser, storage owner

**Invitation**:
A one-time authorization from the Household Owner allowing one specified Google identity to become the second Member.
_Avoid_: Registration, signup link

**Recovery Code**:
A one-time secret held by a Member that authorizes binding their existing Home Drive identity to a new Google identity after account loss.
_Avoid_: Backup password, administrator reset code

**Security History**:
The household-visible record of identity, membership, recovery, session-revocation, and permanent-deletion events. It excludes private filenames and ordinary File activity.
_Avoid_: Activity feed, browsing history

**Library**:
The authorization boundary containing Files and Folders. A Library is either one Member's Personal Library or the household's Shared Library.
_Avoid_: Drive, bucket

**Personal Library**:
The private collection of Files and Folders belonging to one Member. The other Member cannot access it.
_Avoid_: My Drive, private bucket

**Sealed Library**:
A former Member's preserved Personal Library that no active Member can access. It can only be recovered by its Member or permanently removed through the guarded deletion process.
_Avoid_: Orphaned Library, inherited files

**Shared Library**:
The collection of Files and Folders accessible to and collectively governed by both Members.
_Avoid_: Team drive, public folder

**Library Item**:
A stable, named member of a Library hierarchy. Every Library Item is either a File or a Folder.
_Avoid_: Node, entry, object

**File**:
A stable item identity that a Member can organize, preview when supported, and download. Renaming, moving, recycling, or restoring preserves that identity; copying creates a new File.
_Avoid_: Object, blob

**File Content**:
The bytes belonging exclusively to one File. A completed File is healthy only while its metadata and referenced File Content both exist; copying a File creates independent File Content.
_Avoid_: File identity, MinIO object

**File Health**:
Whether a retained File's expected File Content exists and passes integrity verification. File Health is independent of whether the File is active, recycled, sealed, or undergoing permanent deletion.
_Avoid_: File lifecycle, availability status

**Upload**:
A resumable transfer of bytes intended to become a File. An Upload remains separate from Folder contents, search, Recent, and storage totals until it completes verification and becomes a File; it expires after seven days without activity.
_Avoid_: Partial File, temporary File

**Copy Operation**:
A resumable preparation of independent File or Folder copies. Its results remain unpublished until every required copy is verified and the complete destination tree can appear atomically.
_Avoid_: Partial copy, shared File

**Folder**:
A stable, named container used to organize Files and other Folders within a Library. Renaming, moving, recycling, or restoring preserves that identity; copying creates a new Folder and new identities for everything copied beneath it.
_Avoid_: Directory, prefix

**Root Folder**:
The permanent top-level Folder of one Library. It is the parent of every top-level File and Folder and cannot itself be renamed, moved, copied, recycled, or deleted.
_Avoid_: Root directory, bucket root

**Recycle Bin**:
Temporary holding for recycled Files and Folder subtrees before restoration or permanent removal. A recycled Folder remains one unit with its descendants and is scheduled for permanent deletion after 30 days.
_Avoid_: Trash, deleted-items bucket

**Permanent Deletion**:
The irreversible removal of a recycled File or Folder subtree and its File Content. Once Permanent Deletion begins, the affected Library Items cannot be restored.
_Avoid_: Emptying, ordinary deletion
