/**
 * Import function triggers from their respective submodules:
 * const {onCall} = require("firebase-functions/v2/https");
 * const {onDocumentWritten} = require("firebase-functions/v2/firestore");
 * See a full list of supported triggers at https://firebase.google.com/docs/functions
 */
// Create and deploy your first functions
// https://firebase.google.com/docs/functions/get-started

const functions = require("firebase-functions");
const admin = require("firebase-admin");
const {getStorage} = require("firebase-admin/storage");
// ✅ Required for getStorage
admin.initializeApp();

exports.signInUser = functions.https.onCall(async (data, context) => {
  // Extract arguments from the request
  const {
    email,
    password,
    companyName,
    mobileNo,
    deviceId,
    iceCandidate,
  } = data;

  // Validate required fields
  if (!email || !password || !companyName ||
    !mobileNo || !deviceId || !iceCandidate) {
    throw new functions.https.HttpsError(
        "invalid-argument",
        "All fields are required.",
    );
  }

  try {
    const db = admin.database();

    // Step 1: Go to "Users" node
    const usersRef = db.ref("Users");

    // Step 2: Create a node with the email as the node name
    const emailNodeRef = usersRef.child(email.replace(/\./g, ","));
    // Replace dots with commas for Firebase keys

    // Step 3: Store user information under the email node
    await emailNodeRef.set({
      Id: email, // Using email as the ID
      Password: password,
      CompanyName: companyName,
      Email: email,
    });

    // Step 4: Create "ESP" and "mobile" folders under the email node
    // const espRef = emailNodeRef.child("ESP");
    const mobileRef = emailNodeRef.child("Mobile");

    // Step 5: Go to the "mobile" node
    const mobileNoNodeRef = mobileRef.child(mobileNo);

    // Step 6: Store mobile-specific information under the mobile no node
    await mobileNoNodeRef.set({
      userId: email, // Using email as the userId
      DeviceId: deviceId,
      ICECandidate: iceCandidate,
    });

    // Return success message
    return {message: "Registration successful"};
  } catch (error) {
    console.error("Error in signInUser function:", error);
    throw new functions.https.HttpsError(
        "internal",
        "An error occurred while processing your request.",
    );
  }
});

// create user with details new ok
exports.createUserDetails = functions.https.onCall(async (data, context) => {
  const {
    mobileNo,
    deviceId,
    name,
    companyName,
    email,
    address,
    city,
    pin,
  } = data;

  const db = admin.database();
  const usersRef = db.ref("users");

  try {
    // Generate a new unique user ID
    const newUserRef = usersRef.push();
    const newUserId = newUserRef.key;

    // User structure (no "info" node)
    const userData = {
      mobileNo,
      deviceId,
      name,
      companyName,
      email,
      address,
      city,
      pin,
      groups: true,
      operators: true,
      tools: true,
      production: true,
      quality: true,
      tooluse: true,
      notifications: true,
    };

    // Set user data directly under /users/{userId}
    await newUserRef.set(userData);

    return {
      userId: newUserId,
      status: "success",
      message: "User structure created successfully",
    };
  } catch (error) {
    console.error("Error creating user structure:", error);
    throw new functions.https.HttpsError(
        "unknown",
        "Failed to create user structure: " + error.message,
    );
  }
});

// verify user mobile no new ok
exports.verifyUserByMobileNo = functions.https.onCall(async (data, context) => {
  // function is called in MainActivity to verify whether user is registered
  // modified
  const mobileNo = data.mobileNo;
  // Mobile number provided as input

  if (!mobileNo) {
    throw new functions.https.HttpsError("invalid-argument", "Mobile "+
      "number must be provided.");
  }

  try {
    // Search for the user by mobile number in the 'users' node
    const usersRef = admin.database().ref("users");
    const snapshot = await usersRef.orderByChild("mobileNo")
        .equalTo(mobileNo).once("value");

    // Check if user exists
    if (snapshot.exists()) {
      let userData = null;

      snapshot.forEach((childSnapshot) => {
        const userNode = childSnapshot.key;
        // This is the node name (user ID)
        const userInfo = childSnapshot.val();

        // Collect user details
        userData = {
          nodeName: userNode,
          name: userInfo.name,
          companyName: userInfo.companyName,
          deviceId: userInfo.deviceId,
          mobileNo: userInfo.mobileNo,
          email: userInfo.email,
        };
      });

      // Return user data
      return {registered: true, userData: userData};
    } else {
      // If no user found with the mobile number
      return {registered: false, message: "User not found."};
    }
  } catch (error) {
    console.error("Error verifying user:", error);
    throw new functions.https.HttpsError("internal", "Error verifying user.");
  }
});

// create group new ok
exports.createGroup = functions.https.onCall(async (data, context) => {
  // function is called in CreateGroupActivity to create new group
  // modified
  const {groupName, companyName, adminMail, memberId} = data;

  // Input validation
  if (!groupName || !adminMail || !memberId || !companyName) {
    throw new functions.https.HttpsError("invalid-argument",
        "Missing required fields.");
  }

  const db = admin.database();
  const groupRef = db.ref(`groups`).push();// Generate a new group key

  try {
    // Create sub-nodes under the newly created group node
    await groupRef.set({
      groupName: groupName,
      adminMail: adminMail,
      companyName: companyName,
      images: true,
      members: {
        [memberId]: {
          permission: "admin", // Set permission to "admin"
        },
      },
      quality: true,
    });

    // Add the group to the user's node under 'users/groupAdminId/groups'
    const userGroupsRef =
      db.ref(`users/${memberId}/groups/${groupRef.key}`);
    await userGroupsRef.set({
      permission: "admin", // Set permission to "admin"
    });

    // Firebase Storage: Check if the "groups" folder exists
    const bucket = admin.storage().bucket();
    const folderPath = `groups/`;// The main "groups" folder

    try {
      const [files] = await bucket.getFiles({prefix: folderPath});

      if (files.length === 0) {
        // If the "groups" folder does not exist, create it
        const rootFolder = bucket.file(`groups/.placeholder`);
        await rootFolder.save("");// Create empty placeholder file in "groups"
        console.log(`"groups" folder created in Firebase Storage`);
      }

      // Create a subfolder for the group using groupRef.key
      const groupFolder = bucket.file(`groups/${groupRef.key}/.placeholder`);
      await groupFolder.save("");// Create placeholder file in new group folder
      console.log(`Subfolder "${groupRef.key}" created in "groups" folder`);
    } catch (storageError) {
      console.error("Error checking / creating storage folder:", storageError);
      throw new functions.https.HttpsError("internal",
          "Failed to create storage folder");
    }

    console.log(`Group "${groupName}" created successfully under groups`);
    return {success: true, message: "Group created successfully"};
  } catch (error) {
    console.error("Error creating group:", error);
    throw new functions.https.HttpsError("internal", "Failed to create group");
  }
});

// join group new ok
exports.joinGroup = functions.https.onCall(async (data, context) => {
  const {groupName, companyName, groupId, userId} = data;

  const db = admin.database();
  const groupsRef = db.ref("groups");

  try {
    if ((groupName && companyName) && !groupId) {
      // Search all groups to find match
      const snapshot = await groupsRef.once("value");

      let groupFound = false;
      let matchedGroupKey = "";

      snapshot.forEach((groupSnap) => {
        const group = groupSnap.val();
        if (
          group.groupName === groupName &&
          group.companyName === companyName
        ) {
          groupFound = true;
          matchedGroupKey = groupSnap.key;
        }
      });

      if (groupFound) {
        const membersRef = groupsRef.
            child(`${matchedGroupKey}/members/${userId}`);
        const memberSnap = await membersRef.once("value");

        if (memberSnap.exists()) {
          return {success: false,
            message: "You are already a member."};
        } else {
          await membersRef.set({permission: "new"});
          return {success: true,
            message: "Request to join group sent successfully."};
        }
      } else {
        return {success: false,
          message: "Group not found with provided name and company."};
      }
    } else if (groupId) {
      const groupRef = groupsRef.child(groupId);
      const groupSnap = await groupRef.once("value");

      if (!groupSnap.exists()) {
        return {success: false, message: "Group ID not found."};
      }

      const membersRef = groupRef.child(`members/${userId}`);
      const memberSnap = await membersRef.once("value");

      if (memberSnap.exists()) {
        return {success: false, message: "You are already a member."};
      } else {
        await membersRef.set({permission: "new"});
        return {success: true,
          message: "Request to join group sent successfully."};
      }
    } else {
      return {success: false,
        message: "Insufficient information provided."};
    }
  } catch (error) {
    console.error("joinGroup error:", error);
    return {success: false, message: "An error occurred. Please try again."};
  }
});

// list groups in AdminFragment AddProductionActivity, QualityFragment new ok
exports.listGroups = functions.https.onCall(async (data, context) => {
  const userId = data.userId;

  console.log("listGroups triggered for:", userId);

  if (!userId) {
    throw new functions.https.HttpsError("invalid-argument",
        "User ID is required.");
  }

  try {
    const database = admin.database();
    const userGroupsRef = database.ref(`users/${userId}/groups`);
    const userGroupsSnapshot = await userGroupsRef.once("value");

    const combinedGroups = [];

    if (userGroupsSnapshot.exists()) {
      const groupsData = userGroupsSnapshot.val();

      const groupIds = Object.keys(groupsData);

      for (const groupId of groupIds) {
        const permission = groupsData[groupId].permission;

        // Get group info from global group path
        const groupRef = database.ref(`groups/${groupId}`);
        const groupSnapshot = await groupRef.once("value");

        if (groupSnapshot.exists()) {
          const groupInfo = groupSnapshot.val();

          const groupObject = {
            groupId: groupId,
            groupName: groupInfo.groupName || "",
            adminMail: groupInfo.adminMail || "",
            companyName: groupInfo.companyName || "",
            permission: permission || "user",
          };

          combinedGroups.push(groupObject);
        }
      }
    }
    console.log("Returning combined group data:", combinedGroups);
    return combinedGroups;
  } catch (error) {
    console.error("Error listing groups:", error);
    throw new functions.https.HttpsError("unknown", "Failed to list groups");
  }
});

// upload images uploadfragment new ok
exports.uploadImage = functions.https.onCall(async (data, context) => {
  const {
    imageName,
    imageUrl0,
    imageUrl1,
    imageUrl2,
    imageUrl3,
    groupId,
    userId,
    description,
    revision,
    uploadDate,
  } = data;

  // Validate input data
  if (!imageName || !imageUrl0 || !groupId || !userId ||
    !description || !revision || !uploadDate) {
    throw new functions.https.HttpsError("invalid-argument",
        "Missing required fields.");
  }

  // Replace dots in the image name with commas for Firebase compatibility
  const sanitizedName = imageName.replace(/\./g, ",");
  // Reference to the specific image node in the database
  const groupRef = admin.database()
      .ref(`/groups/${groupId}/images`);
  const imageRef = groupRef.child(sanitizedName);
  try {
    // Check if an image with the same name already exists
    const snapshot = await imageRef.once("value");
    if (snapshot.exists()) {
      throw new functions.https.HttpsError("already-exists",
          "An image with this name already exists.");
    }
    // Generate a unique ID for the image
    const newImageRef = groupRef.push(); // Create a new child reference
    const imageId = newImageRef.key; // Retrieve the unique key for this child
    // Prepare image data
    const imageData = {
      imageName: imageName,
      imageId: imageId,
      imageUrl0: imageUrl0 || null,
      imageUrl1: imageUrl1 || null,
      imageUrl2: imageUrl2 || null,
      imageUrl3: imageUrl3 || null,
      groupId: groupId,
      userId: userId,
      description: description,
      revision: revision,
      uploadDate: uploadDate,
    };

    // Save the image metadata in Firebase Realtime Database
    await imageRef.set(imageData);

    return {success: true, message: "Image uploaded successfully."};
  } catch (error) {
    console.error("Error uploading image: ", error);
    throw new functions.https.HttpsError("unknown",
        "Error uploading image.", error);
  }
});

// list images imagelistfragment,QualityFragment new ok
exports.listImages = functions.https.onCall(async (data, context) => {
  // Function is called in ImageListFragment to list images
  // modified
  const {groupId} = data;

  try {
    // Get a reference to the images node in Realtime Database
    const imagesRef = admin.database().ref(`groups/${groupId}/images`);

    // Fetch all image nodes under the images node
    const snapshot = await imagesRef.once("value");
    if (!snapshot.exists()) {
      throw new functions.https.HttpsError("not-found",
          "No images found for the given group.");
    }

    // Create an array to hold image data
    const imagesList = [];

    // Iterate through the images and fetch user data for each userId
    const userPromises = [];

    snapshot.forEach((childSnapshot) => {
      const imageData = childSnapshot.val();
      const userId = imageData.userId;

      // Fetch the user's name for this userId from the 'users' node
      const userPromise = admin.database()
          .ref(`users/${userId}/name`)
          .once("value")
          .then((userSnapshot) => {
            const userName = userSnapshot.val() || "Unknown User";

            // Add image data to the list including user name
            imagesList.push({
              imageName: imageData.imageName,
              imageUrl0: imageData.imageUrl0,
              imageUrl1: imageData.imageUrl1,
              imageUrl2: imageData.imageUrl2,
              imageUrl3: imageData.imageUrl3,
              userId: imageData.userId,
              name: userName, // Add the user's name
              description: imageData.description,
              revision: imageData.revision,
              uploadDate: imageData.uploadDate,
            });
          });

      userPromises.push(userPromise);
    });

    // Wait for all user promises to resolve
    await Promise.all(userPromises);

    // Get a reference to the group info node in Realtime Database
    const groupRef = admin.database().ref(`groups/${groupId}`);
    const snapshotGroup = await groupRef.once("value");
    const groupData = snapshotGroup.val();
    const groupName = groupData.groupName;
    const companyName = groupData.companyName;

    console.log("List of images:", imagesList, "Group Name:", groupName);

    // Return the list of images and group information to the client
    return {success: true, images: imagesList, groupName, companyName};
  } catch (error) {
    console.error("Error listing images:", error);
    throw new functions.https.HttpsError("internal", "Error listing images.");
  }
});

// list users new ok
exports.listUsers = functions.https.onCall(async (data, context) => {
  // function is called in VendorsFragment to list vendors
  // modified
  const {userId, groupId} = data;

  console.log("Received userId:", userId, "groupId:", groupId);

  // Check for required parameters
  if (!userId || !groupId) {
    console.error("No userId or groupId provided");
    throw new functions.https.HttpsError(
        "invalid-argument",
        "The function must be called with a userId and groupId.",
    );
  }

  try {
    // Fetch the list of all members in the group
    const membersRef = admin.database().ref(`groups/${groupId}/members`);
    const membersSnapshot = await membersRef.once("value");
    const membersData = membersSnapshot.val();

    if (!membersData) {
      console.error("No members found in the group");
      throw new functions.https.HttpsError("not-found",
          "No members found in the group.");
    }

    const memberKeys = Object.keys(membersData); // List of member user IDs
    const memberDetailsList = [];

    // Fetch member details from the 'users' node using a for...of loop
    for (const memberId of memberKeys) {
      try {
        const userRef = admin.database().ref(`users/${memberId}`);
        const userSnapshot = await userRef.once("value");
        const userInfo = userSnapshot.val();
        console.log("userInfo==========", userInfo);

        if (userInfo) {
          // Get the permission for each member
          const memberPermissionRef = admin.database()
              .ref(`groups/${groupId}/members/${memberId}`);
          const memberPermissionSnapshot = await memberPermissionRef
              .once("value");
          const memberPermissionData = memberPermissionSnapshot.val();
          console.log("permission==========", memberPermissionData);

          memberDetailsList.push({
            userId: memberId,
            address: userInfo.address || "N/A",
            companyName: userInfo.companyName || "N/A",
            deviceId: userInfo.deviceId || "N/A",
            email: userInfo.email || "N/A",
            mobileNo: userInfo.mobileNo || "N/A",
            name: userInfo.name || "N/A",
            permission: memberPermissionData.permission || "new",
          });
          console.log("memberdetails========", memberDetailsList);
        } else {
          console.warn(`No user info found for member ID: ${memberId}`);
        }
      } catch (error) {
        console.error(`Error get user info for member ID: ${memberId}`, error);
      }
    }

    // Return the list of member details
    console.log("Final member details list:", memberDetailsList);
    return {
      members: memberDetailsList,
    };
  } catch (error) {
    console.error("Error retrieving members from the group:", error);
    throw new functions.https.HttpsError("internal",
        "Unable to retrieve members.");
  }
});

// confirm users new ok
exports.confirmUser = functions.https.onCall(async (data, context) => {
  // Function is called in ProfileActivity to register user in the app
  // modified
  const {userId, groupId} = data;

  try {
    // Log the process
    console.log(`Updating permission user: ${userId} in group: ${groupId}`);

    // Update permission in members node
    const membersRef = admin.database()
        .ref(`groups/${groupId}/members/${userId}`);
    await membersRef.update({permission: "user"});
    console.log(`Permission updated in group member node for user: ${userId}`);

    // Update permission in user's groups
    const userGroupsRef = admin.database()
        .ref(`users/${userId}/groups/${groupId}`);
    await userGroupsRef.update({permission: "user"});
    console.log(`Permission updated in user group node for group: ${groupId}`);

    return {success: true};
  } catch (error) {
    console.error("Error updating permissions for user:", userId,
        " in group:", groupId, error);
    throw new functions.https.HttpsError("internal",
        "Unable to update permissions");
  }
});

// delete users new ok
exports.deleteUser = functions.https.onCall(async (data, context) => {
  // Function is called in ProfileActivity to register user in the app
  // modified
  const {userId, groupId} = data;

  try {
    // Log the process
    console.log(`Deleting user: ${userId} from group: ${groupId}`);

    // Delete userId node in group members
    const membersRef = admin.database()
        .ref(`groups/${groupId}/members/${userId}`);
    await membersRef.remove();// Remove the userId node
    console.log(`User: ${userId} removed from group members `+
        `node for group: ${groupId}`);

    // Delete groupId node in user's groups
    const userGroupsRef = admin.database()
        .ref(`users/${userId}/groups/${groupId}`);
    await userGroupsRef.remove();// Remove the groupId node in user's groups
    console.log(`Group: ${groupId} removed from user's `+
        `group node for user: ${userId}`);

    return {success: true};
  } catch (error) {
    console.error("Error deleting user:", userId,
        " from group:", groupId, error);
    throw new functions.https.HttpsError("internal",
        "Unable to delete user or group");
  }
});

// Function is called in UserActivity to list group images new ok
exports.listUserImages = functions.https.onCall(async (data, context) => {
  const {userId, groupId} = data;

  try {
    // Reference to the downloads node for given userId in Realtime Database
    const imagesRef = admin.database()
        .ref(`users/${userId}/groups/${groupId}/downloads`);

    // Fetch all image nodes under the downloads node
    const snapshot = await imagesRef.once("value");

    if (!snapshot.exists()) {
      throw new functions.https.HttpsError("not-found",
          "No images found for the given user.");
    }
    // Create array to hold image data and array to store user names ,image
    const imagesList = [];
    const imageInfoPromises = [];

    snapshot.forEach((childSnapshot) => {
      const imageData = childSnapshot.val();

      // Only process images that belong to the given groupId
      if (imageData.groupId === groupId) {
        const currentUserId = imageData.userId;
        const sanitizedName = imageData.imageName.replace(/\./g, ",");

        // Fetch user name and image info as part of a single promise
        const imagePromise = admin.database()
            .ref(`users/${currentUserId}/name`).once("value")
            .then((userSnapshot) => {
              const userName = userSnapshot.val() || "Unknown User";

              return admin.database()
                  .ref(`groups/${groupId}/images/${sanitizedName}`)
                  .once("value")
                  .then((imageSnapshot) => {
                    const imageInfo = imageSnapshot.val();

                    if (imageInfo) {
                      // Add image data to imagesList with user ,image details
                      imagesList.push({
                        imageName: imageInfo.imageName,
                        imageUrl0: imageInfo.imageUrl0,
                        imageUrl1: imageInfo.imageUrl1,
                        imageUrl2: imageInfo.imageUrl2,
                        imageUrl3: imageInfo.imageUrl3,
                        userId: currentUserId,
                        name: userName,
                        description: imageInfo.description,
                        revision: imageInfo.revision,
                        uploadDate: imageInfo.uploadDate,
                      });
                    }
                  });
            });

        // Add the combined promise to the imageInfoPromises array
        imageInfoPromises.push(imagePromise);
      }
    });

    // Wait for all promises to resolve
    await Promise.all(imageInfoPromises);

    // Return the list of images along with user names
    return {success: true, images: imagesList};
  } catch (error) {
    console.error("Error listing images:", error);
    throw new functions.https.HttpsError("internal", "Error listing images.");
  }
});

// Function is called in ImageActivity to downloadImage image with data new ok
exports.downloadImage = functions.https.onCall(async (data, context) => {
  const {groupId, imageName, userId} = data;
  console.log("userId =====", userId);
  let filePath = "";

  try {
    const imagesRef = admin.database().ref(`groups/${groupId}/images`);
    const snapshot = await imagesRef.once("value");

    if (!snapshot.exists()) {
      throw new functions.https.HttpsError("not-found",
          "No images found for the given group.");
    }

    let imageData = null;

    // Normalize imageName for comparison
    snapshot.forEach((childSnapshot) => {
      const imageDataTemp = childSnapshot.val();
      const imageNameTemp = imageDataTemp.imageName;

      const imageNameWithoutExtension = imageNameTemp.includes(".") ?
        imageNameTemp.split(".").slice(0, -1).join(".") :
        imageNameTemp;

      if (imageNameWithoutExtension === imageName) {
        imageData = imageDataTemp;
      }
    });

    if (!imageData) {
      throw new functions.https.HttpsError("not-found", "Image not found.");
    }

    console.log("Retrieved image data:", imageData);

    const userDownloadsRef = admin
        .database()
        .ref(`users/${userId}/groups/${groupId}/downloads`);
    const downloadsSnapshot = await userDownloadsRef.once("value");

    let alreadyExists = false;

    downloadsSnapshot.forEach((childSnap) => {
      const existing = childSnap.val();

      const existingImageName = existing.imageName;
      let existingImageNameWithoutExt = "";
      if (existingImageName && existingImageName.includes(".")) {
        existingImageNameWithoutExt = existingImageName
            .split(".").slice(0, -1).join(".");
      } else {
        existingImageNameWithoutExt = existingImageName;
      }
      if (existingImageNameWithoutExt === imageName) {
        alreadyExists = true;
      }
    });

    if (alreadyExists) {
      console.log("already exists");
      let existingDownloadId = null;
      // Find the existing downloadId
      downloadsSnapshot.forEach((childSnap) => {
        const existing = childSnap.val();
        const existingImageName = existing.imageName;
        let existingImageNameWithoutExt = "";
        if (existingImageName && existingImageName.includes(".")) {
          existingImageNameWithoutExt = existingImageName
              .split(".").slice(0, -1).join(".");
        } else {
          existingImageNameWithoutExt = existingImageName;
        }
        if (existingImageNameWithoutExt === imageName) {
          existingDownloadId = childSnap.key; // Get the downloadId
        }
      });
      return {
        success: false,
        message: "Image already downloaded.",
        status: "already exists",
        downloadId: existingDownloadId,
        description: imageData.description,
        imageUrl0: imageData.imageUrl0,
        imageUrl1: imageData.imageUrl1,
        imageUrl2: imageData.imageUrl2,
        imageUrl3: imageData.imageUrl3,
        revision: imageData.revision,
        uploadDate: imageData.uploadDate,
      };
    }
    const downloadsRef = userDownloadsRef.push();
    const downloadId = downloadsRef.key;
    const imageDataWithoutUrls = {...imageData};
    delete imageDataWithoutUrls.imageUrl0;
    delete imageDataWithoutUrls.imageUrl1;
    delete imageDataWithoutUrls.imageUrl2;
    delete imageDataWithoutUrls.imageUrl3;
    delete imageDataWithoutUrls.description;
    delete imageDataWithoutUrls.revision;
    delete imageDataWithoutUrls.uploadDate;
    await downloadsRef.set(imageDataWithoutUrls);
    filePath = `groups/${groupId}/${imageName}`;
    return {
      success: true,
      downloadId,
      description: imageData.description,
      imageUrl0: imageData.imageUrl0,
      imageUrl1: imageData.imageUrl1,
      imageUrl2: imageData.imageUrl2,
      imageUrl3: imageData.imageUrl3,
      revision: imageData.revision,
      uploadDate: imageData.uploadDate,
    };
  } catch (error) {
    console.error("Error in downloading image:", {
      error: error.message,
      filePath,
      groupId,
      imageName,
    });
    throw new functions.https.HttpsError("internal", "Eror downloading image");
  }
});

// Cloud Function to get user data by userId
exports.getUser = functions.https.onCall(async (data, context) => {
  const userId = data.userId;
  if (!userId) {
    throw new functions.https.HttpsError("invalid-argument",
        "User ID is required.");
  }
  try {
    const userRef = admin.database().ref(`users/${userId}`);
    const snapshot = await userRef.once("value");
    if (!snapshot.exists()) {
      throw new functions.https.HttpsError("not-found",
          "User not found.");
    }
    console.log("snapshot==========", snapshot.val() );
    return snapshot.val();
  } catch (error) {
    throw new functions.https.HttpsError("unknown",
        "Failed to retrieve user data.", error);
  }
});

// Cloud Function to save user data by userId
exports.saveUser = functions.https.onCall(async (data, context) => {
  const {userId, name, address, companyName, deviceId, email} = data;

  if (!userId || !name || !address || !companyName || !deviceId || !email) {
    throw new functions.https.HttpsError("invalid-argument",
        "All fields are required.");
  }

  try {
    const userRef = admin.database().ref(`users/${userId}`);
    await userRef.update({
      name: name,
      address: address,
      companyName: companyName,
      deviceId: deviceId,
      email: email,
    });

    return {message: "User data updated successfully."};
  } catch (error) {
    throw new functions.https.HttpsError("unknown",
        "Failed to update user data.", error);
  }
});

exports.updateImage = functions.https.onCall(async (data, context) => {
  // Function is called in UploadFagment to upload image with data
  // modified
  const {
    imageName,
    imageUrl0,
    imageUrl1,
    imageUrl2,
    imageUrl3,
    groupId,
    userId,
    description,
    revision,
    uploadDate,
  } = data;

  // Validate input data
  if (!imageName || !imageUrl0 || !groupId || !userId ||
    !description || !revision || !uploadDate) {
    throw new functions.https.HttpsError("invalid-argument",
        "Missing required fields.");
  }
  const sanitizedName = imageName.replace(/\./g, ",");
  const groupRef = admin.database()
      .ref(`/groups/${groupId}/images/${sanitizedName}`);
  try {
    // const imageId = groupRef.push().key();
    const imageData = {
      imageName: imageName,
      // imageId: imageId,
      imageUrl0: imageUrl0 || null,
      imageUrl1: imageUrl1 || null,
      imageUrl2: imageUrl2 || null,
      imageUrl3: imageUrl3 || null,
      groupId: groupId,
      userId: userId,
      description: description,
      revision: revision,
      uploadDate: uploadDate,
    };

    // Save the image metadata in Firebase Realtime Database
    await groupRef.update(imageData);

    return {success: true, message: "Image uploaded successfully."};
  } catch (error) {
    console.error("Error uploading image: ", error);
    throw new functions.https.HttpsError("unknown",
        "Error uploading image.", error);
  }
});

exports.deleteImage = functions.https.onCall(async (data, context) => {
  const {groupId, imageName} = data;

  try {
    // 1. Remove extension from imageName to get plainName
    const plainName = imageName;
    // imageName.split(".").slice(0, -1).join(".");
    console.log("plainName=====", plainName);

    // 2. Get list of all member IDs
    const membersRef = admin.database().ref(`groups/${groupId}/members`);
    const membersSnapshot = await membersRef.once("value");

    const memberIds = [];
    membersSnapshot.forEach((snap) => {
      memberIds.push(snap.key);
    });

    // 3. For each member, delete matching downloads
    for (const memberId of memberIds) {
      const downloadsRef = admin.database().ref(`users/${memberId}/groups`);
      const downloadsSnapshot = await downloadsRef.once("value");

      downloadsSnapshot.forEach((downloadSnap) => {
        const downloadData = downloadSnap.val();
        if (
          downloadData.groupId === groupId &&
          downloadData.imageName === plainName
        ) {
          downloadSnap.ref.remove();
          console.log(`Deleted download for ${plainName} from ${memberId}`);
        }
      });
    }

    // 4. Delete image files from Firebase Storage
    const bucket = admin.storage().bucket("supervisor-e9311.appspot.com");
    const storagePath = `groups/${groupId}/${plainName}/`;
    const [files] = await bucket.getFiles({prefix: storagePath});

    if (files.length > 0) {
      const deletePromises = files.map((file) => file.delete());
      await Promise.all(deletePromises);
      console.log(`Deleted storage folder and its contents: ${storagePath}`);
    } else {
      console.log(`No files found in folder: ${storagePath}`);
    }

    // 5. Delete image node from Realtime Database
    const imageNodeRef = admin.database()
        .ref(`groups/${groupId}/images/${plainName}`);
    const imageSnapshot = await imageNodeRef.once("value");

    if (imageSnapshot.exists()) {
      await imageNodeRef.remove();
      console.log(`Deleted image node: ${plainName}`);
    } else {
      console.log(`Image node not found: ${plainName}`);
    }

    // 6. Return success message
    return {message: `Image '${plainName}' deleted successfully.`};
  } catch (error) {
    console.error("Error deleting image:", error);
    throw new functions.https.HttpsError(
        "unknown",
        "Failed to delete image: " + error.message,
    );
  }
});

// getGroup function to get group info new ok
exports.getGroup = functions.https.onCall(async (data, context) => {
  const {groupId} = data;

  if (!groupId) {
    return {success: false, message: "Group ID is required."};
  }
  try {
    const groupRef = admin.database().ref(`groups/${groupId}`);
    const snapshot = await groupRef.once("value");
    if (!snapshot.exists()) {
      return {success: false, message: "Group not found."};
    }
    const groupData = snapshot.val();
    const result = {
      success: true,
      group: {
        adminMail: groupData.adminMail || "",
        companyName: groupData.companyName || "",
        groupName: groupData.groupName || "",
      },
    };
    console.log("result===", result);
    return result;
  } catch (error) {
    console.error("Error getting group:", error);
    return {success: false, message: "Error retrieving group data."};
  }
});

// saveGroup function to get group info new ok
exports.saveGroup = functions.https.onCall(async (data, context) => {
  const {groupId, groupName, adminMail} = data;

  // Validate inputs
  if (!groupId || !groupName || !adminMail) {
    throw new functions.https.HttpsError(
        "invalid-argument",
        "Missing one or more required fields: groupId, groupName, adminMail.",
    );
  }
  try {
    const groupRef = admin.database().ref(`groups/${groupId}`);
    // Check if group exists
    const snapshot = await groupRef.once("value");
    if (!snapshot.exists()) {
      throw new functions.https.HttpsError("not-found", "Group not found.");
    }
    // Update group data
    await groupRef.update({
      groupName: groupName,
      adminMail: adminMail,
    });
    return {
      success: true,
      message: "Group saved successfully.",
    };
  } catch (error) {
    console.error("Error saving group data:", error);
    throw new functions.https.HttpsError(
        "internal",
        "Failed to save group data.",
        error,
    );
  }
});

const twilio = require("twilio");
// Twilio configuration for sending SMS
const twilioAccountSid = "AC69f3c06a2605c33f740f112715e8f6e8";
const twilioAuthToken = "c51ecb758dd14ea402827c9c4adb6cc5";
const twilioPhoneNumber = "+12295131280";
const client = twilio(twilioAccountSid, twilioAuthToken);

exports.addOperators = functions.https.onCall(async (data, context) => {
  const {mobileNo, name, userId} = data;
  const db = admin.database();
  let isMember = false;
  let operatorId = null;

  // Check if the user is registered or a member
  const usersSnapshot = await db.ref("users").once("value");
  usersSnapshot.forEach((userSnapshot) => {
    const userData = userSnapshot.val();
    if (userData.mobileNo === mobileNo && userData.name === name) {
      operatorId = userSnapshot.key;
      isMember = true;
      return true; // Stop iteration once found
    }
  });

  if (isMember) {
    // User is a registered member
    await db.ref(`data/${userId}/operators/${operatorId}`).set(true);
    await db.ref(`data/${operatorId}/worker/${userId}`).set(true);
  } else {
    // User is not registered - add as guest
    await db.ref(`data/${userId}/operators/${mobileNo}`).set(true);
    await db.ref(`users/guest/${mobileNo}`).set({
      mobileNo: mobileNo,
      name: name,
    });

    // Send an invitation SMS to join the app
    const smsMessage = `Hello ${name}, you'r invited to join app. Download `+
      `and join the group!`;
    try {
      await client.messages.create({
        body: smsMessage,
        from: twilioPhoneNumber,
        to: mobileNo,
      });
      console.log("Invitation SMS sent successfully");
    } catch (error) {
      console.error("Failed to send invitation SMS:", error);
      throw new functions.https.HttpsError("internal", "Failed to send "+
        "invitation SMS");
    }
  }

  return {success: true, message: "Operator processed successfully"};
});

exports.listOperators = functions.https.onCall(async (data, context) => {
  const {userId} = data;
  if (!userId) {
    throw new functions.https.HttpsError("invalid-argument", "The function"+
      " must be called with a userId parameter.");
  }
  const operatorsRef = admin.database().ref(`data/${userId}/operators`);
  const usersRef = admin.database().ref("users");

  try {
    const snapshot = await operatorsRef.once("value");
    if (!snapshot.exists()) {
      return [];
    }
    const operatorIds = Object.keys(snapshot.val());
    const operators = [];
    for (const operatorId of operatorIds) {
      const userSnapshot = await usersRef.child(operatorId).once("value");
      if (userSnapshot.exists()) {
        const operatorData = userSnapshot.val();
        operatorData.operatorId = operatorId; // node id as operatorId
        operators.push(operatorData);
      }
    }
    console.log("operators========", operators);
    return operators;
  } catch (error) {
    console.error("Error fetching operators:", error);
    throw new functions.https.HttpsError("internal", "Error "+
      "fetching operators data.");
  }
});

exports.deleteOperators = functions.https.onCall(async (data, context) => {
  const {userId, operatorId} = data;
  if (!userId || !operatorId) {
    throw new functions.https.HttpsError("invalid-argument", "The function "+
      "must be called with userId and operatorId parameters.");
  }
  const userRef = admin.database()
      .ref(`data/${userId}/operators/${operatorId}`);
  const operatorsRef = admin.database()
      .ref(`data/${operatorId}/worker/${userId}`);

  try {
    const userSnapshot = await userRef.once("value");
    const operatorSnapshot = await operatorsRef.once("value");
    if (!userSnapshot.exists() || !operatorSnapshot.exists()) {
      return "Operator or worker relationship not found.";
    }
    // Delete the entries
    await userRef.remove();
    await operatorsRef.remove();
    return "Operator removed from group.";
  } catch (error) {
    console.error("Error removing operator:", error);
    throw new functions.https.HttpsError("internal", "Error removing "+
      "operator from the group.");
  }
});

// cloud function to get size of memory used new ok
exports.getUserSize = functions.https.onCall(async (data, context) => {
  const userId = data.userId;
  if (!userId) {
    throw new functions.https.HttpsError("invalid-argument",
        "The function must be called with a userId.");
  }

  const db = admin.database();
  const bucket = getStorage().bucket(); // Default storage bucket
  const groupNames = [];

  try {
    // Step 1: Get all groups for the user
    const groupsSnapshot = await db.ref(`data/${userId}/groups`).once("value");

    if (!groupsSnapshot.exists()) {
      return {sizeInBytes: 0, fileCount: 0,
        message: "No groups found for user."};
    }

    const groupsData = groupsSnapshot.val();

    // Step 2: Filter groups where permission is 'admin'
    for (const groupName in groupsData) {
      if (Object.prototype.hasOwnProperty.call(groupsData, groupName)) {
        const group = groupsData[groupName];
        if (group.permission === "admin") {
          groupNames.push(groupName);
        }
      }
    }

    if (groupNames.length === 0) {
      return {sizeInBytes: 0, fileCount: 0, message: "No admin groups found."};
    }

    // Step 3: Get total size and file count of these group
    // folders from Firebase Storage
    let totalSize = 0;
    let fileCount = 0;

    for (const groupName of groupNames) {
      const [files] = await bucket.getFiles({prefix: `groups/${groupName}/`});

      for (const file of files) {
        if (file.metadata && file.metadata.size) {
          totalSize += parseInt(file.metadata.size, 10);
        }
        fileCount++;
      }
    }
    return {
      sizeInBytes: totalSize,
      fileCount: fileCount,
      message: "Storage details fetched successfully.",
    };
  } catch (error) {
    console.error("Error calculating storage size:", error);
    throw new functions.https.HttpsError("internal", error.message);
  }
});

//  cloud function to share imgage with users new ok
exports.shareImage = functions.https.onCall(async (data, context) => {
  const {groupId, imageName, selectedUsers} = data;

  console.log("Selected Users for Sharing:", selectedUsers);
  console.log("Selected imageName:", imageName);
  console.log("Selected groupId:", groupId);

  try {
    // 1. Sanitize imageName (replace . with ,)
    const modifiedImageName = imageName.replace(/\./g, ",");

    // 2. Go to groups/${groupId}/images
    const imagesRef = admin.database().ref(`groups/${groupId}/images`);
    const snapshot = await imagesRef.once("value");

    if (!snapshot.exists()) {
      throw new functions.https.HttpsError("not-found",
          "No images found for the given group.");
    }

    // 3. Loop through image nodes
    let imageData = null;
    snapshot.forEach((childSnap) => {
      const nodeKey = childSnap.key;
      if (nodeKey === modifiedImageName) {
        imageData = childSnap.val(); // 6. Get image data from node
      }
    });

    if (!imageData) {
      throw new functions.https.HttpsError("not-found", "Image not found.");
    }

    const result = [];

    // 7. Loop through selected users
    for (const user of selectedUsers) {
      const userId = user.userId;
      const userDownloadsRef = admin.database()
          .ref(`users/${userId}/groups/${groupId}/downloads`);
      const downloadsSnapshot = await userDownloadsRef.once("value");

      let alreadyExists = false;

      // 9. Check if image already shared
      downloadsSnapshot.forEach((childSnap) => {
        const existing = childSnap.val();
        if (
          existing.imageName === imageName
        ) {
          alreadyExists = true;
        }
      });

      if (alreadyExists) {
        result.push({userId, status: "already exists"});
        continue; // Skip to next user
      }

      // 12. Remove sensitive fields
      const imageDataWithoutUrls = {...imageData};
      delete imageDataWithoutUrls.imageUrl0;
      delete imageDataWithoutUrls.imageUrl1;
      delete imageDataWithoutUrls.imageUrl2;
      delete imageDataWithoutUrls.imageUrl3;
      delete imageDataWithoutUrls.description;
      delete imageDataWithoutUrls.revision;
      delete imageDataWithoutUrls.uploadDate;

      // Add required fields to match uniqueness check
      imageDataWithoutUrls.groupId = groupId;
      imageDataWithoutUrls.imageName = imageName;
      imageDataWithoutUrls.userId = userId;

      // 13. Create new unique ID under users/${userId}/downloads
      const newRef = userDownloadsRef.push();
      await newRef.set(imageDataWithoutUrls);

      // 15. Add to result
      result.push({userId, status: "shared", shareId: newRef.key});
    }

    // 16. Loop complete
    return {
      success: true,
      shared: result,
      message: "Image sharing complete.",
    };
  } catch (error) {
    console.error("Error in shareImage:", error);
    throw new functions.https.HttpsError("internal", error.message ||
        "Error sharing image.");
  }
});

//  cloud function to get production of user new ok
exports.getProduction = functions.https.onCall(async (data, context) => {
  const userId = data.userId;
  const fromDate = data.fromDate; // expected format: 'yyyy-MM-dd'
  const toDate = data.toDate; // expected format: 'yyyy-MM-dd'

  if (!userId || !fromDate || !toDate) {
    throw new functions.https.HttpsError("invalid-argument",
        "Missing required parameters.");
  }
  try {
    const dbRef = admin.database().ref(`users/${userId}/production`);
    const snapshot = await dbRef.orderByChild("date").
        startAt(fromDate).endAt(toDate).once("value");
    const results = [];
    snapshot.forEach((child) => {
      const item = child.val();
      results.push({
        date: item.date || "",
        time: item.time || "",
        groupName: item.groupName || "",
        imageName: item.imageName || "",
        qty: item.qty || 0,
      });
    });
    return {status: "success", data: results};
  } catch (error) {
    console.error("Error fetching production data:", error);
    throw new functions.https.HttpsError("internal",
        "Unable to fetch production data.");
  }
});

//  cloud function to get tooluse of user
exports.getToolUse = functions.https.onCall(async (data, context) => {
  const {userid, fromdate, todate} = data;
  if (!userid || !fromdate || !todate) {
    throw new functions.https.HttpsError("invalid-argument",
        "Missing required parameters.");
  }
  try {
    const toolsRef = admin.database().ref(`users/${userid}/tools`);
    const snapshot = await toolsRef.once("value");
    const results = [];
    snapshot.forEach((childSnap) => {
      const tool = childSnap.val();
      const entryDate = tool.Date; // assumed to be in "YYYY-MM-DD" format
      if (entryDate >= fromdate && entryDate <= todate) {
        results.push({
          Date: tool.Date || "",
          Time: tool.Time || "",
          tooltype: tool.tooltype || "",
          size: tool.size || "",
          action: tool.action || "",
          reason: tool.reason || "",
        });
      }
    });
    return {status: "success", data: results};
  } catch (error) {
    console.error("Error fetching tool use data:", error);
    throw new functions.https.HttpsError("internal",
        "Error fetching tool use data");
  }
});

// cloud function to submit production addproductionactivity new ok
exports.submitProduction = functions.https.onCall(async (data, context) => {
  const {
    date, time, userId, groupId, groupName,
    imageName, quantity, rejection,
  } = data;

  const requiredFields = ["date", "time", "userId", "groupId", "groupName",
    "imageName", "quantity", "rejection"];
  for (const field of requiredFields) {
    if (!Object.prototype.hasOwnProperty.call(data, field)) {
      throw new functions.https.HttpsError("invalid-argument",
          `Missing required parameter: ${field}`);
    }
  }

  const db = admin.database();

  try {
    // 1. Remove extension from imageName
    let imageNameWithoutExtension = imageName;
    const lastDotIndex = imageName.lastIndexOf(".");
    if (lastDotIndex !== -1) {
      imageNameWithoutExtension = imageName.substring(0, lastDotIndex);
    }

    // 2. Get adminId from image node
    const adminIdSnapshot = await db
        .ref(`groups/${groupId}/images/${imageNameWithoutExtension}/userId`)
        .once("value");
    const adminId = adminIdSnapshot.val();
    if (!adminId) {
      throw new functions.https.HttpsError("not-found",
          "AdminId not found from image node.");
    }

    // 3. Get admin company name
    const adminCompanySnapshot = await db
        .ref(`users/${adminId}/companyName`)
        .once("value");
    const adminCompanyName = adminCompanySnapshot.val();
    if (!adminCompanyName) {
      throw new functions.https.HttpsError("not-found",
          "Admin companyName not found.");
    }

    // 4. Get user company name
    const userCompanySnapshot = await db
        .ref(`users/${userId}/companyName`)
        .once("value");
    const userCompanyName = userCompanySnapshot.val();
    if (!userCompanyName) {
      throw new functions.https.HttpsError("not-found",
          "User companyName not found.");
    }

    // 5. Generate userId_serial as nodeKey
    const userProductionPath = `production/${groupId}/${userId}`;
    const userProductionSnapshot = await db.ref(userProductionPath)
        .once("value");
    const productionCount = userProductionSnapshot.numChildren();
    const serial = (productionCount + 1).toString().padStart(3, "0");
    const nodeKey = `${userId}_${serial}`;

    // 6. Write to production/{groupId}/{userId}/{nodeKey}
    const productionData = {
      nodeKey,
      date,
      time,
      userId,
      userCompanyName,
      adminId,
      adminCompanyName,
      groupId,
      groupName,
      imageName,
      quantity,
      rejection,
      quality: "OK",
    };
    await db.ref(`${userProductionPath}/${nodeKey}`).set(productionData);

    // 7. Save nodeKey under admin and user
    const userEntry = {
      nodeKey,
      groupId,
      permission: "user",
    };
    const adminEntry = {
      nodeKey,
      groupId,
      permission: "admin",
    };
    // create admin node key saperately
    const adminProductionPath = `production/${groupId}/${adminId}`;
    const adminProductionSnapshot = await db.ref(adminProductionPath)
        .once("value");
    const adminCount = adminProductionSnapshot.numChildren();
    const adminserial = (adminCount + 1).toString().padStart(3, "0");
    const adminodeKey = `${userId}_${serial}_${adminserial}`;

    await db.ref(`users/${userId}/production/${nodeKey}`).set(userEntry);
    await db.ref(`users/${adminId}/production/${adminodeKey}`).set(adminEntry);

    // 8. Update quality totals
    const qualityTotalRef = db
        .ref(`quality/${groupId}/${imageNameWithoutExtension}/${userId}`);
    const totalSnapshot = await qualityTotalRef.once("value");
    const totalData = totalSnapshot.val() || {};
    const prevQty = parseInt(totalData.totalQty) || 0;
    const prevRejection = parseInt(totalData.totalRejection) || 0;
    const newQty = parseInt(quantity) || 0;
    const newRejection = parseInt(rejection) || 0;
    await qualityTotalRef.update({
      totalQty: prevQty + newQty,
      totalRejection: prevRejection + newRejection,
    });

    return {success: true, message: "Production submitted successfully.",
      nodeKey};
  } catch (error) {
    console.error("Error submitting production:", error);
    throw new functions.https.HttpsError("internal", error.message ||
      "Unknown error");
  }
});

// function for getProduction in ProductionFragment new ok
exports.getProductionData = functions.https.onCall(async (data, context) => {
  const {userId} = data;

  if (!userId) {
    throw new functions.https.HttpsError("invalid-argument",
        "Missing userId.");
  }

  const db = admin.database();
  const productionList = [];

  try {
    // 1. Get all production entries from users/userId/production
    const userProductionSnapshot = await db.ref(`users/${userId}/production`)
        .once("value");
    const tempProductionList = userProductionSnapshot.val();
    console.log("templist", tempProductionList);
    if (!tempProductionList) {
      return productionList; // Return empty if none found
    }

    // 2. Loop through each nodeKey
    const entries = Object.entries(tempProductionList);

    for (const [nodeKey, value] of entries) {
      const groupId = value.groupId;
      const permission = value.permission;
      const keyId = value.nodeKey;

      console.log("groupId: ", groupId);
      console.log("userId: ", userId);
      console.log("nodeKey: ", nodeKey);
      console.log("Key: ", keyId);

      if (!groupId || !nodeKey) continue;

      // 3. Fetch full production data from production/groupId/userId/nodeKey
      const prodSnapshot = await db
          .ref(`production/${groupId}/${keyId}`).once("value");
      const prodData = prodSnapshot.val();

      if (prodData) {
        const dataList = {
          nodeKey: prodData.nodeKey || "",
          adminCompanyName: prodData.adminCompanyName || "",
          adminId: prodData.adminId || "",
          date: prodData.date || "",
          groupId: prodData.groupId || "",
          groupName: prodData.groupName || "",
          imageName: prodData.imageName || "",
          quality: prodData.quality || "",
          quantity: prodData.quantity || "",
          rejection: prodData.rejection || "",
          time: prodData.time || "",
          userCompanyName: prodData.userCompanyName || "",
          userId: prodData.userId || "",
          permission: permission || "",
        };
        productionList.push(dataList);
        console.log("production list ====", productionList);
      }
    }

    return productionList;
  } catch (error) {
    console.error("Error getting production data:", error);
    throw new functions.https.HttpsError("internal",
        "Failed to retrieve production data.");
  }
});

// function to list admin groups only AddQualityActivity new ok
exports.listAdminGroups = functions.https.onCall(async (data, context) => {
  const userId = data.userId;

  console.log("listGroups triggered for:", userId);
  if (!userId) {
    throw new functions.https.HttpsError("invalid-argument",
        "User ID is required.");
  }
  try {
    const database = admin.database();
    const userGroupsRef = database.ref(`users/${userId}/groups`);
    const userGroupsSnapshot = await userGroupsRef.once("value");

    const combinedGroups = [];

    if (userGroupsSnapshot.exists()) {
      const groupsData = userGroupsSnapshot.val();
      const groupIds = Object.keys(groupsData);

      for (const groupId of groupIds) {
        const permission = groupsData[groupId].permission;

        // ✅ Only include groups where permission is "admin"
        if (permission === "admin") {
          // Get group info from global group path
          const groupRef = database.ref(`groups/${groupId}`);
          const groupSnapshot = await groupRef.once("value");

          if (groupSnapshot.exists()) {
            const groupInfo = groupSnapshot.val();

            const groupObject = {
              groupId: groupId,
              groupName: groupInfo.groupName || "",
              adminMail: groupInfo.adminMail || "",
              companyName: groupInfo.companyName || "",
              permission: permission,
            };

            combinedGroups.push(groupObject);
          }
        }
      }
    }

    console.log("Returning filtered group data (admin only):", combinedGroups);
    return combinedGroups;
  } catch (error) {
    console.error("Error listing groups:", error);
    throw new functions.https.HttpsError("unknown", "Failed to list groups");
  }
});

// function to list admin groups only AddQualityActivity new ok
exports.submitQualityData = functions.https.onCall(async (data, context) => {
  // Destructure incoming data from the client
  const {
    userId,
    nodeKey,
    groupId,
    companyName,
    date,
    time,
    groupName,
    imageName,
    qualityIssue,
    qualityNote,
    rejectionQty,
    imgurl1,
    imgurl2,
    imgurl3,
  } = data;

  // ----------------------------
  // 1. Input Validation
  // ----------------------------
  if (
    !userId || !nodeKey || !groupId || !companyName || !date || !time ||
    !groupName || !imageName || !qualityIssue || !qualityNote ||
    rejectionQty === undefined || rejectionQty === null
  ) {
    throw new functions.https.HttpsError(
        "invalid-argument",
        "Missing required parameters.",
    );
  }

  // ----------------------------
  // 2. Prepare references
  // ----------------------------
  const db = admin.database();

  // Remove file extension from image name
  let imageNameWithoutExtension = imageName;
  if (imageName.includes(".")) {
    imageNameWithoutExtension = imageName.
        substring(0, imageName.lastIndexOf("."));
  }

  // Path in Realtime Database to change production data quality not ok
  const productionEntryPath = `production/${groupId}/${nodeKey}`;
  const productionRef = db.ref(productionEntryPath);

  // Path in Realtime Database to store quality entry
  const qualityEntryPath = `quality/${groupId}/`+
    `${imageNameWithoutExtension}/${userId}/${date}/${time}`;
  const qualityRef = db.ref(qualityEntryPath);

  try {
    // ----------------------------
    // 3. Write Quality Data and update production data to Realtime Database
    // ----------------------------
    await productionRef.update({
      quality: "NotOK",
    });

    await qualityRef.update({
      userId,
      groupId,
      groupName,
      companyName,
      imageName,
      qualityIssue,
      qualityNote,
      rejectionQty,
      date,
      time,
      imgurl1: imgurl1 || "",
      imgurl2: imgurl2 || "",
      imgurl3: imgurl3 || "",
    });

    // ----------------------------
    // 4. Update Cumulative Quality Quantity
    // ----------------------------
    const summaryRef = db.ref(`quality/${groupId}/`+
      `${imageNameWithoutExtension}/${userId}`);
    const summarySnapshot = await summaryRef.once("value");
    const existingData = summarySnapshot.val() || {};

    // Parse previous quantity and new quantity
    const prevQty = parseInt(existingData.qualityQty || "0", 10);
    const newQty = parseInt(rejectionQty, 10);

    if (isNaN(newQty)) {
      throw new functions.https.HttpsError(
          "invalid-argument",
          "rejectionQty must be a number.",
      );
    }

    const updatedQty = prevQty + newQty;

    // Update total quality quantity
    await summaryRef.update({
      qualityQty: updatedQty,
    });

    // ----------------------------
    // 5. Return Success Response
    // ----------------------------
    return {
      success: true,
      message: "Quality data submitted successfully.",
    };
  } catch (error) {
    console.error("submitQualityData error:", error);
    throw new functions.https.HttpsError(
        "internal",
        error.message || "Unknown server error",
    );
  }
});

// function to list quality data QualityFragment new ok
exports.getQualityScore = functions.https.onCall(async (data, context) => {
  // 1. Extract the groupId and imageName from the request data
  const {groupId, imageName} = data;
  const db = admin.database();
  // Validate required parameters
  if (!groupId || !imageName) {
    throw new functions.https.HttpsError(
        "invalid-argument",
        "Missing required parameters: groupId and imageName must be provided",
    );
  }

  try {
    // 2. Go to realtime database path "quality/{groupId}/{imageName}"
    const qualityRef = db.ref(`quality/${groupId}/${imageName}`);
    const qualitySnapshot = await qualityRef.once("value");

    // Check if any data exists at this location
    if (!qualitySnapshot.exists()) {
      throw new functions.https.HttpsError(
          "not-found",
          "No quality data found for the specified group and image",
      );
    }

    const resultList = [];
    const qualityData = qualitySnapshot.val();
    // 3. Get list of all nodes (userId list)
    const userIds = Object.keys(qualityData);

    // 5. For each userId in the list
    for (const userId of userIds) {
      // Get the user's quality data
      const userData = qualityData[userId];
      // Get values with appropriate field name handling
      // Handle both field naming conventions (quality/quantity/rejection)
      const qualityQty = userData
          .qualityQty !== undefined ? userData.qualityQty : "0";
      const totalQty = userData.totalQty !== undefined ? userData.totalQty :
                      (userData.quantity !== undefined ? userData.quantity :
                      "0");
      const totalRejection = userData.totalRejection !== undefined ?
                            userData.totalRejection : (userData.rejection !==
                            undefined ? userData.rejection : "0");

      // 6. Go to "users/{userId}"
      const userRef = db.ref(`users/${userId}`);
      const userSnapshot = await userRef.once("value");

      // 7. Get name, companyName values
      let name = "";
      let companyName = "";
      if (userSnapshot.exists()) {
        const userProfileData = userSnapshot.val();
        name = userProfileData.name || "";
        companyName = userProfileData.companyName || "";
      }
      // 8. Add to result list with userId, name,
      // companyName, qualityQty, totalQty, totalRejection
      resultList.push({
        userId,
        name,
        companyName,
        qualityQty: qualityQty.toString(),
        totalQty: totalQty.toString(),
        totalRejection: totalRejection.toString(),
      });
    }
    console.log("Quality score data retrieved successfully:", resultList);
    // Return the result
    return {
      success: true,
      data: resultList,
    };
  } catch (error) {
    console.error("Error fetching quality score data:", error);
    // Return appropriate error
    throw new functions.https.HttpsError(
        "internal",
        "Failed to retrieve quality score data: " + error.message,
    );
  }
});

// function to list quality data QualityActivity new ok
exports.getQualityData = functions.https.onCall(async (data, context) => {
  const {userId, groupId, imageName, nodeKey} = data;

  if (!userId || !groupId || !imageName || !nodeKey) {
    throw new functions.https.HttpsError("invalid-argument",
        "Missing parameters.");
  }

  const result = [];

  try {
    const baseRef = admin.database().
        ref(`quality/${groupId}/${imageName}/${userId}`);
    const dateSnapshot = await baseRef.once("value");

    if (!dateSnapshot.exists()) {
      return {message: "No data found", qualityData: []};
    }

    const dateData = dateSnapshot.val();

    for (const dateKey in dateData) {
      if (Object.prototype.hasOwnProperty.call(dateData, dateKey)) {
        const timeNodes = dateData[dateKey];
        if (timeNodes) {
          for (const timeKey in timeNodes) {
            if (Object.prototype.hasOwnProperty.call(timeNodes, timeKey)) {
              const timeNodeData = timeNodes[timeKey];
              if (timeNodeData) {
                result.push({
                  data: timeNodeData,
                  nodeKey: nodeKey,
                });
              }
            }
          }
        }
      }
    }
    return {qualityData: result};
  } catch (error) {
    console.error("Error fetching quality data:", error);
    throw new functions.https.HttpsError("internal",
        "Unable to fetch quality data");
  }
});
